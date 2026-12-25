import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { fixtures } from '../src/lib/scan/fixtures.ts';
import { leagueRows } from '../src/lib/scan/league.ts';
import { accountScans, cleanScan } from '../src/lib/scan/account.ts';
import { parseReport } from '../src/lib/scan/report.ts';
import { analyze } from '../src/lib/insights/engine.ts';

test('50 simulated results have two consistent stat columns and a confirmed Atlas side', () => {
  assert.equal(fixtures.length, 50);
  assert.equal(new Set(fixtures.map((f) => f.at)).size, 50);
  assert.equal(new Set(fixtures.map((f) => f.self)).size, 2);
  for (const f of fixtures) {
    const {
      data: { stats: s, score, names },
      self,
    } = cleanScan(f);
    assert.deepEqual(Object.keys(s).sort(), [...leagueRows].sort());
    assert.equal(names[self], 'Atlas FC');
    assert.equal(s.possession[0] + s.possession[1], 100);
    for (const i of [0, 1]) {
      assert.ok(score[i] <= s.onTarget[i] && s.onTarget[i] <= s.shots[i]);
      assert.ok(s.completed[i] <= s.passes[i]);
      assert.equal(s.saves[i], s.onTarget[1 - i] - score[1 - i]);
    }
  }
  const summary = analyze(fixtures, '1v1');
  assert.equal(summary.count, 50);
  assert.deepEqual(summary.record, { wins: 30, draws: 10, losses: 10 });
});

test('reads the league tiles without mistaking them for a date or 1v1 label', () => {
  const report = parseReport(
    'City FC 1 1 North WB\n45% Possession 55%\n2 Shots 17\n1 Shots On Target 13\n112 Passes 95\nT7 Successful Passes 61\n11 Saves 0',
  );
  assert.equal(report.mode, '1v1');
  assert.deepEqual(report.names, ['City FC', 'North WB']);
  assert.deepEqual(report.score, [1, 1]);
  assert.deepEqual(report.stats.completed, [77, 61]);
  assert.deepEqual(report.stats.saves, [11, 0]);
  assert.deepEqual(parseReport('Team stats\n45 Possession 55\n2 Shots 17').score, [null, null]);
});

test('sample records sync across two sessions in the sample table only', async () => {
  const records = new Map();
  const client = createClient('https://fixture.invalid', 'local-test', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (link, init) => {
        const { pathname, searchParams: q } = new URL(link);
        assert.equal(pathname, '/rest/v1/player_sample_scans');
        if (init.method === 'POST') {
          for (const row of JSON.parse(init.body)) {
            assert.equal(row.player_id, 'A');
            records.set(row.scanned_at, { ...row, revision: 1 });
          }
          return new Response(null, { status: 201 });
        }
        assert.equal(q.get('player_id'), 'eq.A');
        if (init.method === 'DELETE') {
          const ids = q.get('scanned_at').slice(4, -1).split(',').map(Number);
          for (const id of ids) records.delete(id);
          return new Response(null, { status: 204 });
        }
        return Response.json([...records.values()]);
      },
    },
  });
  const phone = accountScans(client, 'A', true),
    desktop = accountScans(client, 'A', true);
  await phone.add(fixtures);
  assert.equal((await desktop.list()).length, 50);
  await desktop.add(fixtures);
  const manual = { ...fixtures[0], at: Date.now() };
  await desktop.add([manual]);
  const ids = fixtures.map((f) => f.at);
  await assert.rejects(accountScans(client, 'A').clearSamples(ids), /Only test records/);
  await phone.clearSamples(ids);
  assert.deepEqual(
    (await desktop.list()).map((s) => s.at),
    [manual.at],
  );
});

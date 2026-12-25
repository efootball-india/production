import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { accountScans, cleanScan, ScanConflict } from '../src/lib/scan/account.ts';
import { examples } from '../src/lib/scan/report.ts';

const match = (at, mode = 0) => ({
  at,
  data: examples[mode],
  playedOn: '2026-08-12',
  self: 0,
  minutes: 10,
});

// Use the shipped Supabase client. Only the HTTP transport is replaced.
function database() {
  const records = new Map();
  let loseReply = false;
  const client = createClient('https://offline.invalid', 'test-only', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (url, init) => {
        const { pathname, searchParams: q } = new URL(url);
        assert.equal(pathname, '/rest/v1/player_match_scans');
        if (init.method === 'POST') {
          assert.equal(q.get('on_conflict'), 'player_id,scanned_at');
          assert.match(new Headers(init.headers).get('prefer'), /resolution=ignore-duplicates/);
          for (const row of JSON.parse(init.body)) {
            const id = row.player_id + '/' + row.scanned_at;
            if (!records.has(id)) records.set(id, { ...row, revision: 1 });
          }
          if (loseReply) {
            loseReply = false;
            return Response.json({ message: 'interrupted' }, { status: 400 });
          }
          return new Response(null, { status: 201 });
        }
        assert.match(q.get('player_id'), /^eq\./);
        let rows = [...records.values()].filter((r) => 'eq.' + r.player_id === q.get('player_id'));
        const at = q.get('scanned_at');
        if (at?.startsWith('in.'))
          rows = rows.filter((r) => at.slice(4, -1).split(',').includes(String(r.scanned_at)));
        if (at?.startsWith('lt.')) rows = rows.filter((r) => r.scanned_at < Number(at.slice(3)));
        if (init.method === 'GET') {
          if (q.has('limit')) {
            assert.equal(q.get('order'), 'scanned_at.desc');
            rows = rows
              .sort((a, b) => b.scanned_at - a.scanned_at)
              .slice(0, Number(q.get('limit')));
          }
          return Response.json(rows);
        }
        const row = rows.find(
          (r) => 'eq.' + r.scanned_at === at && 'eq.' + r.revision === q.get('revision'),
        );
        if (!row) return Response.json([]);
        if (init.method === 'PATCH') Object.assign(row, JSON.parse(init.body));
        else if (init.method === 'DELETE') records.delete(row.player_id + '/' + row.scanned_at);
        else assert.fail(init.method);
        return Response.json([row]);
      },
    },
  });
  return {
    forPlayer: (id) => accountScans(client, id),
    interrupt: () => {
      loseReply = true;
    },
    records,
  };
}

test('a second device sees both modes, updated attribution, and deletion only for its own player', async () => {
  const db = database();
  const phone = db.forPlayer('A'),
    desktop = db.forPlayer('A'),
    other = db.forPlayer('B');
  await phone.add([match(1)]);
  await desktop.add([match(2, 1)]);
  assert.deepEqual(await other.list(), []);
  await other.add([match(1)]);
  const before = await desktop.list();
  assert.deepEqual(
    before.map((s) => s.data.mode),
    ['Co-op', '1v1'],
  );
  await desktop.change({ ...before[0], self: 2, minutes: undefined }, false);
  const updated = await phone.list();
  assert.equal(updated[0].self, 2);
  assert.equal(updated[0].minutes, undefined);
  await assert.rejects(phone.change(before[0], true), ScanConflict);
  await assert.rejects(phone.change(before[0], false), ScanConflict);
  await phone.change(updated[1], true);
  assert.deepEqual(
    (await desktop.list()).map((s) => s.at),
    [2],
  );
  assert.deepEqual(
    (await other.list()).map((s) => s.at),
    [1],
  );
});

test('import is paginated, safe to retry and keeps newer account edits', async () => {
  const db = database(),
    store = db.forPlayer('A');
  const old = Array.from({ length: 405 }, (_, i) => ({ at: i + 1, data: examples[i % 2] }));
  db.interrupt();
  await assert.rejects(store.add(old));
  assert.equal((await store.list()).length, 50);
  await store.add(old);
  const all = await store.list();
  assert.equal(all.length, 405);
  assert.equal(all[0].at, 405);
  assert.equal(all.at(-1).at, 1);
  await store.change({ ...all[0], self: 1, playedOn: '2026-09-01' }, false);
  const replay = await store.add(old);
  assert.equal(replay.at(-1).self, 1);
  assert.equal((await store.list()).length, 405);
  await assert.rejects(store.add([match(1, 1)]), ScanConflict);
});

test('only report data and explicit metadata leave the browser', async () => {
  const db = database(),
    store = db.forPlayer('A');
  await store.add([
    {
      ...match(3),
      photo: 'private pixels',
      data: { ...examples[0], ocr: 'private text' },
      player_id: 'B',
    },
  ]);
  const saved = db.records.get('A/3');
  assert.equal(saved.player_id, 'A');
  assert.equal(saved.self_index, 0);
  assert.doesNotMatch(JSON.stringify(saved), /private/);
  for (const changes of [
    { self: 2 },
    { minutes: -1 },
    { playedOn: '2026-02-31' },
    { at: NaN },
    { data: { ...examples[0], stats: { shots: [1, 'bad'] } } },
  ])
    assert.throws(() => cleanScan({ ...match(4), ...changes }));
});

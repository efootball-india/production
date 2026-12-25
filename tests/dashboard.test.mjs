import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtures } from '../src/lib/scan/fixtures.ts';
import { atlas } from '../src/lib/insights/example.ts';
import {
  analyze,
  compareTeams,
  matchFacts,
  metricSeries,
  metricForMatch,
} from '../src/lib/insights/engine.ts';

test('form, record, goals and changes of side use the selected player column', () => {
  const facts = fixtures.map(matchFacts);
  assert.equal(
    facts.reduce((s, f) => s + f.goals, 0),
    89,
  );
  assert.equal(
    facts.reduce((s, f) => s + f.against, 0),
    43,
  );
  assert.equal(
    facts
      .slice(-10)
      .map((f) => f.result)
      .join(''),
    'WWDWWWWWLW',
  );
  assert.equal(metricForMatch(fixtures[49], 'goals').value, 3);
  assert.equal(metricForMatch(fixtures[49], 'conceded').value, 1);
  assert.deepEqual(analyze(fixtures.slice(-10), '1v1').record, { wins: 8, draws: 1, losses: 1 });
});

test('team comparisons weight attempts, pair missing rows and distinguish zero', () => {
  const [a, b, c] = structuredClone(fixtures.slice(0, 3));
  for (const row of [a, b, c]) row.self = 0;
  a.data.stats.shots = [10, 5];
  a.data.stats.onTarget = [2, 0];
  b.data.stats.shots = [2, 3];
  b.data.stats.onTarget = [2, 2];
  c.data.stats.shots = [7, null];
  c.data.stats.onTarget = [6, 1];
  const pairs = compareTeams([a, b, c]);
  const shot = pairs.find((p) => p.id === 'accuracy');
  assert.deepEqual([shot.n, shot.mine, shot.rival], [2, 33.3, 25]);
  assert.equal(pairs.find((p) => p.id === 'shots').mine, 6);
  assert.equal(compareTeams([a]).find((p) => p.id === 'accuracy').rival, 0);
  assert.equal(
    compareTeams([c]).find((p) => p.id === 'shots'),
    undefined,
  );
});

test('unscored games and individual co-op are never counted as defeats', () => {
  const missing = structuredClone(fixtures[0]);
  missing.data.score = [null, 1];
  assert.equal(matchFacts(missing).result, null);
  assert.equal(metricForMatch(missing, 'winRate'), null);
  const coop = atlas.filter((e) => e.data.mode === 'Co-op');
  assert.equal(matchFacts(coop[0]).result, null);
  assert.deepEqual(compareTeams(coop), []);
});

test('every trend covers its selected history exactly once, even with partial buckets', () => {
  for (const n of [0, 1, 7, 10, 11, 16, 20, 47, 50, 100]) {
    const rows = atlas.slice(0, n);
    const groups = metricSeries(rows);
    assert.ok(groups.length <= 10);
    assert.deepEqual(
      groups.flatMap((g) => rows.slice(g.first, g.end)),
      rows,
    );
    for (const g of groups) {
      const values = analyze(rows.slice(g.first, g.end), '1v1').metrics;
      assert.deepEqual(g.metrics, values);
    }
  }
});

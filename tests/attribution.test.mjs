import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atlas } from '../src/lib/insights/example.ts';
import { attributed, sameMatch } from '../src/lib/insights/history.ts';
import { analyze, ask } from '../src/lib/insights/engine.ts';

test('Atlas is reproducible and uses the player column on either side', () => {
  const solo = analyze(atlas, '1v1');
  const coop = analyze(atlas, 'Co-op');
  assert.equal(solo.count, 100);
  assert.equal(coop.count, 30);
  assert.equal(coop.record, null);
  assert.deepEqual([...new Set(atlas.slice(0, 100).map((row) => row.self))].sort(), [0, 1]);
  const attempts = atlas.slice(90, 100).reduce((n, r) => n + r.data.stats.shots[r.self], 0);
  const targets = atlas.slice(90, 100).reduce((n, r) => n + r.data.stats.onTarget[r.self], 0);
  assert.equal(
    solo.metrics.find((m) => m.id === 'accuracy').recent,
    Math.round((targets / attempts) * 1000) / 10,
  );
  assert.ok(ask(atlas, '1v1', 'How accurate were my shots in the last 10?').includes(String(attempts)));
});
test('unattributed historical scans and co-op team totals never become individual records', () => {
  const [example] = atlas;
  assert.equal(attributed({ at: example.at, data: example.data }), false);
  assert.equal(attributed({ ...example, self: undefined }), false);
  assert.equal(attributed({ ...example, self: 3 }), false);
  assert.equal(attributed({ ...example, playedOn: '' }), false);
  assert.equal(attributed({ ...example, data: { ...example.data, mode: 'Co-op' } }), false);
  assert.equal(attributed(example), true);
});
test('duplicate warning survives a different save time, reversed columns and name case', () => {
  const [example] = atlas;
  const other = structuredClone(example);
  other.at += 5000;
  other.data.names = other.data.names.reverse().map((n) => n.toUpperCase());
  other.data.score.reverse();
  for (const row of Object.values(other.data.stats)) row.reverse();
  assert.ok(sameMatch(example, other));
  assert.ok(!sameMatch(example, { ...other, playedOn: '2026-10-23' }));
  other.data.stats.shots[1]++;
  assert.ok(!sameMatch(example, other));
});
test('reports a finite sample range for a scored record only', () => {
  assert.match(ask(atlas, '1v1', 'How reliable is my win rate?'), /39.4% to 58.7%/);
  assert.match(ask(atlas, '1v1', 'How reliable is my win rate in my last 10 games?'), /23.7% to 76.3%/);
  assert.match(ask(atlas, 'Co-op', 'How reliable is my win rate?'), /does not identify/);
  assert.ok(
    analyze(
      atlas.slice(0, 5).map((r) => ({ ...r, minutes: 10 })),
      '1v1',
    ).notes.some((s) => s.includes('10 minutes')),
  );
});
test('a co-op name alone cannot establish the effect of a teammate', () => {
  assert.match(ask(atlas, 'Co-op', 'Did I play better with Kavi?'), /confirmed line-ups/);
  assert.match(ask(atlas, 'Co-op', 'What is my shot share?'), /opposing team/);
});

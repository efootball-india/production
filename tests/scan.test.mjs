// node --experimental-strip-types --test tests/scan.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReport, examples, available } from '../src/lib/scan/report.ts';

test('two-sided stats read from the middle column and keep a real zero', () => {
  const r = parseReport(
    'Match Stats\nFalcons 3–1 Lions\n56% Possession 44%\n12 Shots 7\n0 Offsides 2\n141 Successful Passes 91',
  );
  assert.equal(r.mode, '1v1');
  assert.equal(r.scope, 'teams');
  assert.deepEqual(r.names, ['Falcons', 'Lions']);
  assert.deepEqual(r.score, [3, 1]);
  assert.deepEqual(r.stats.offsides, [0, 2]);
  assert.deepEqual(r.stats.completed, [141, 91]);
});

test('separates three player statistics and team score despite an imperfect row', () => {
  const r = parseReport(
    'Co-op Details\nScore 3-1\nPlayers Raja Dev Sam\nGoals 2 1 O\nAssists 0 1 2\nShots 7 6 2\nPasses 31 55 39\nTackles 5 9 3 111\nSaves 2 3',
  );
  assert.equal(r.mode, 'Co-op');
  assert.equal(r.scope, 'players');
  assert.deepEqual(r.names, ['Raja', 'Dev', 'Sam']);
  assert.deepEqual(r.stats.goals, [2, 1, 0]);
  assert.deepEqual(r.score, [3, 1]);
  assert.equal(r.stats.tackles, undefined);
  assert.equal(r.stats.saves, undefined);
});

test('co-op team stats stay separate from individual performance', () => {
  const r = parseReport('Co-op Match Stats\n15 Shots 9\n9 Shots on Target 3\n6 Saves 1');
  assert.equal(r.mode, 'Co-op');
  assert.equal(r.scope, 'teams');
  assert.deepEqual(r.score, [null, null]);
  const g = parseReport('Co-op\nPlayers Ari Noor\nGoals 2 0\nAssists 0 1\nPasses 18 21');
  assert.equal(g.scope, 'players');
  assert.deepEqual(g.score, [null, null]);
});
test('distinguishes two co-op players from two sides using screen labels', () => {
  const players = parseReport('Co-op Details\nAri Noor\nShots 4 5\nPasses 22 27');
  assert.equal(players.mode, 'Co-op');
  assert.equal(players.scope, 'players');
  assert.deepEqual(players.names, ['Ari', 'Noor']);
  const solo = parseReport('1v1\nPlayers Ari Noor\nAssists 1 0\nShots 7 4');
  assert.equal(solo.mode, '1v1');
  assert.equal(solo.scope, 'teams');
  assert.equal(parseReport('Match Stats\nShots 5 2\nSaves 2 4').mode, '1v1');
});
test('co-op single player rating panel', () => {
  const r = parseReport('Co-op\nAri\nAttack 81\nDefending 67\nPassing 90\nTeamwork 85');
  assert.equal(r.mode, 'Co-op');
  assert.deepEqual(r.names, ['Ari']);
  assert.deepEqual(available(r), ['attack', 'defence', 'passing', 'teamwork']);
});
test('missing or unreadable stats are never filled with example values', () => {
  assert.equal(parseReport('Hello world'), null);
  assert.equal(parseReport('PSG 2 - 1 Bayern\nMatch history'), null);
  assert.equal(parseReport('15 Shots 7'), null);
  const r = parseReport('Shots 8 4\nPasses 175 —\nPossession 140 38');
  assert.equal(r.mode, null);
  assert.deepEqual(r.stats.passes, [175, null]);
  assert.deepEqual(r.stats.possession, [null, 38]);
});
test('sample reports exercise the parser', () => {
  assert.deepEqual(
    examples.map((r) => r.mode),
    ['1v1', 'Co-op'],
  );
  assert.deepEqual(
    examples.map((r) => r.names.length),
    [2, 3],
  );
});

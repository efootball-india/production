// node --experimental-strip-types --test tests/insights.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, ask, eligible } from '../src/lib/insights/engine.ts';

function match(day, stats = {}, score = [null, null], self = 0) {
  return {
    at: day,
    playedOn: new Date(Date.UTC(2025, 0, day)).toISOString().slice(0, 10),
    self,
    data: { mode: '1v1', scope: 'teams', names: ['Atlas', 'Rovers'], score, stats },
  };
}
const solo = (entries) => analyze(entries, '1v1');
const metric = (summary, id) => summary.metrics.find((m) => m.id === id);

test('orders verified matches by actual day then save time without mutating history', () => {
  const first = { ...match(1), at: 99 };
  const tied = { ...match(2), at: 3 };
  const data = [
    tied,
    match(2),
    first,
    match(3, {}, [1, 0], 2),
    match(4, {}, [1, 0], -1),
    { ...match(5), self: null },
    { ...match(6), playedOn: '2025-02-30' },
    { ...match(7), data: { ...match(7).data, mode: null } },
  ];
  assert.deepEqual(
    eligible(data, '1v1').map((m) => m.at),
    [99, 2, 3],
  );
  assert.equal(data[0], tied);
  const s = solo(data);
  assert.equal(s.from, '2025-01-01');
  assert.equal(s.to, '2025-01-02');
  assert.match(s.notes.join(' '), /same day/);
  assert.equal(s.record, null);
  assert.equal(solo([]).from, null);
});

test('attributes the chosen side even when it changes, preserving incomplete scores as unknown results', () => {
  const s = solo([
    match(1, { shots: [5, 9] }, [2, 2]),
    match(2, { shots: [4, 12] }, [1, 3], 1),
    match(3, {}, [1, 2]),
    match(4, {}, [null, 5]),
  ]);
  assert.deepEqual(s.record, { wins: 1, losses: 1, draws: 1 });
  assert.equal(metric(s, 'winRate').value, 33.3);
  assert.equal(metric(s, 'winRate').n, 3);
  assert.equal(metric(s, 'shots').value, 8.5);
  assert.equal(metric(s, 'shotsAgainst').value, 6.5);
  assert.equal(metric(s, 'goals').value, 2);
});

test('uses pooled attempts, keeps real zeroes, prevents unpaired and impossible ratios', () => {
  const data = [
    match(1, { shots: [1, 4], onTarget: [1, 2], passes: [10, 3], completed: [9, 3] }, [1, 0]),
    match(2, { shots: [9, 4], onTarget: [3, 2], passes: [90, 4], completed: [51, 3] }, [1, 1]),
    match(3, { shots: [0, 4], onTarget: [0, 2], passes: [0, 4], completed: [0, 3] }),
    match(4, { shots: [100, 4], onTarget: [null, 2], passes: [null, 4], completed: [30, 3] }),
    match(5, { shots: [3, 4], onTarget: [4, 2], passes: [10, 4], completed: [11, 3] }),
  ];
  const s = solo(data);
  assert.equal(metric(s, 'accuracy').value, 40);
  assert.equal(metric(s, 'accuracy').n, 2);
  assert.equal(metric(s, 'conversion').value, 20);
  assert.equal(metric(s, 'passing').value, 60);
  assert.equal(metric(s, 'shots').n, 4);
  assert.match(ask(data, '1v1', 'My shot accuracy?'), /Only 2 of 5/);
  assert.match(ask([data[2]], '1v1', 'My shot accuracy?'), /at least one attempt/);
  assert.equal(metric(solo([data[2]]), 'shots').value, 0);
  assert.match(s.notes.join(' '), /inconsistent/);
});

test('omits conflicting score, invalid possession totals and malformed player rows independently', () => {
  const s = solo([
    match(
      1,
      { goals: [3, 1], possession: [66, 66], interceptions: [5], tackles: [4, 8], shots: [NaN, 3] },
      [2, 1],
    ),
  ]);
  assert.equal(s.record, null);
  for (const id of ['goals', 'possession', 'interceptions', 'shots'])
    assert.equal(metric(s, id), undefined);
  assert.equal(metric(s, 'tackles').value, 4);
});

test('never assigns a co-op team outcome to an individual or mixes modes', () => {
  const player = {
    ...match(1),
    self: 1,
    data: {
      mode: 'Co-op',
      scope: 'players',
      names: ['A', 'B', 'C'],
      score: [7, 2],
      stats: { goals: [0, 1, 6], assists: [3, 2, 1], passing: [73, 85, 76], win: [1, 1, 1] },
    },
  };
  const team = { ...match(2), data: { ...match(2).data, mode: 'Co-op', score: [5, 0] } };
  const data = [player, team, match(3, {}, [2, 0])];
  const s = analyze(data, 'Co-op');
  assert.equal(s.count, 1);
  assert.equal(s.record, null);
  assert.equal(metric(s, 'winRate'), undefined);
  assert.equal(metric(s, 'goals').value, 1);
  assert.equal(metric(s, 'assists').value, 2);
  assert.match(ask(data, 'Co-op', 'My win rate?'), /does not identify your team/);
  assert.match(ask(data, 'Co-op', 'My passing rating?'), /85/);
  assert.equal(solo(data).count, 1);
});

test('windows are adjacent, non-overlapping and respect minimum coverage', () => {
  const data = Array.from({ length: 100 }, (_, i) =>
    match(
      i + 1,
      {
        shots: [10, 8],
        onTarget: [i < 80 ? 1 : i < 90 ? 4 : 6, 5],
        passes: [100, 80],
        completed: [i < 90 ? 88 : 76, 65],
        interceptions: [i < 94 ? 9 : null, 3],
      },
      i < 90 ? [0, 1] : [1, 0],
    ),
  ).reverse();
  const s = solo(data);
  const m = metric(s, 'accuracy');
  assert.equal(m.value, 18);
  assert.equal(m.prior, 40);
  assert.equal(m.recent, 60);
  assert.equal(m.priorN, 10);
  assert.equal(metric(s, 'interceptions').recent, null);
  assert.equal(metric(s, 'interceptions').recentN, 4);
  assert.equal(metric(solo(data.slice(0, 19)), 'accuracy').recent, null);
  assert.match(ask(data, '1v1', 'What changed?'), /up 20 percentage points/);
  assert.match(ask(data, '1v1', 'What should I work on?'), /Pass completion .*down 12/);
  assert.match(ask(data, '1v1', 'How accurate were my shots in the last 10?'), /60%/);
  assert.match(ask(data, '1v1', 'What % of my shots were on target in the last 10?'), /60%/);
  assert.match(ask(data, '1v1', 'What percentage of passes did I complete?'), /86.8%/);
  assert.match(ask(data, '1v1', 'How many shots on target in my last ten games?'), /60 total/);
  assert.match(ask(data, '1v1', 'What is my win rate over my last 10 games?'), /100%/);
  assert.match(ask(data, '1v1', 'How many interceptions in my last 10?'), /Only 4 of 10/);
  assert.match(ask(data, '1v1', 'What was my passing accuracy?'), /86.8%/);
  assert.match(ask(data, '1v1', 'What about my last 101 matches?'), /needs 101/);
});

test('possession comparison excludes ties and missing scores, and warns on small groups', () => {
  const data = Array.from({ length: 10 }, (_, i) =>
    match(i + 1, { possession: i < 5 ? [60, 40] : [35, 65] }, i < 5 ? [1, 0] : [0, 0]),
  );
  data.push(match(11, { possession: [50, 50] }, [3, 0]), match(12, { possession: [70, 30] }));
  const answer = ask(data, '1v1', 'Do I win more with possession?');
  assert.match(answer, /5 wins in 5 matches/);
  assert.match(answer, /0 wins in 5 matches/);
  assert.match(answer, /1 match at 50% excluded/);
  assert.match(answer, /cannot establish cause/);
  assert.match(ask(data, '1v1', 'Do I win more with over 50% possession?'), /5 wins in 5/);
  assert.match(ask(data, '1v1', 'Do I win more with over 60% possession?'), /I can answer/);
  assert.match(ask(data.slice(0, 6), '1v1', 'Possession vs wins'), /too few/);
  assert.ok(solo(data).insights.some((i) => i.title.includes('Possession')));
});

test('cross-checks finishing against accuracy on complete windows without guessing a cause', () => {
  const data = Array.from({ length: 20 }, (_, i) =>
    match(
      i + 1,
      {
        shots: [10, 8],
        onTarget: [i < 10 ? 4 : 6, 5],
        passes: [100, 80],
        completed: [i < 10 ? 88 : 87, 65],
      },
      i < 10 ? [2, 1] : [1, 0],
    ),
  );
  const s = solo(data);
  assert.match(s.insights[0].body, /60 of 100 shots on target \(60%\), 10 goals \(10% of shots\)/);
  assert.match(s.insights[0].body, /40 of 100 shots on target \(40%\), 20 goals \(20% of shots\)/);
  assert.match(s.insights.at(-1).body, /locations and pressure/);
  for (const q of [
    'Why am I scoring less even though I hit the target more?',
    'Am I finishing better?',
    'What changed?',
  ]) {
    const result = ask(data, '1v1', q);
    assert.match(result, /60 of 100/);
    assert.match(result, /fell by 10/);
  }
  assert.match(
    ask(data, '1v1', 'Why am I scoring less even though I hit the target more?'),
    /cannot explain/,
  );
  assert.match(ask(data, '1v1', 'What should I work on?'), /locations and pressure/);
  data[0].data.stats.onTarget[0] = null;
  assert.equal(
    solo(data).insights.some((i) => i.title.includes('Shot accuracy rose')),
    false,
  );
});

test('unsupported, mixed-mode and ambiguous questions do not generate made-up answers', () => {
  const data = [match(1, { shots: [4, 2] }, [2, 1])];
  const answer = (q) => ask(data, '1v1', q);
  assert.match(answer('What is my xG?'), /location/);
  assert.match(answer('What formation beats 4-3-3?'), /lacks formations/);
  assert.match(answer('Will I win?'), /cannot identify/);
  assert.match(answer('How many shots last month?'), /filter by match count/);
  assert.match(answer('Co-op goals?'), /Switch/);
  assert.match(answer('How many wins against Atlas?'), /I can answer/);
  assert.match(answer('Who is my best teammate?'), /I can answer/);
  assert.match(ask([], '1v1', 'My win rate?'), /Save a reviewed/);
});
test('puts possession and defensive actions into context with two-sided counts', () => {
  const data = [
    match(1, { shots: [4, 8], passes: [105, 200], interceptions: [12, 10] }),
    match(2, { shots: [10, 6], passes: [100, 95], interceptions: [10, 9] }, [null, null], 1),
    match(3, { shots: [110, null], interceptions: [12, null] }),
  ];
  const s = solo(data);
  assert.equal(metric(s, 'shotShare').value, 35.7);
  assert.equal(metric(s, 'shotsPer100').value, 5);
  assert.equal(metric(s, 'interceptionsPer100').value, 7);
  assert.match(ask(data, '1v1', 'My shot share?'), /10 of 28/);
  assert.match(
    ask(data, '1v1', 'Interceptions per 100 opponent passes?'),
    /21 interceptions alongside 300 opponent passes/,
  );
  assert.match(ask(data, '1v1', 'How many shots per 100 passes?'), /10 shots alongside 200 passes/);
});

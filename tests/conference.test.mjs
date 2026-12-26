import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregate,
  competition,
  conferenceOf,
  defaults,
  drawGroups,
  plan,
  potSlots,
  validSlots,
  readOptions,
  resolveScore,
  validDraw,
} from '../src/lib/conference.ts';

const seeds = (c) => Array.from({ length: plan(c).capacity }, (_, i) => 'p' + (i + 1));
const sample = (c) => drawGroups(c, seeds(c), () => 0.37);
function result(g, home = 0, away = 0) {
  return {
    ...g,
    id: g.round + '-' + g.match_number_in_round,
    status: 'completed',
    home_score: home,
    away_score: away,
    home_pens: null,
    away_pens: null,
  };
}

test('options and roster validation', () => {
  assert.equal(conferenceOf({}), null);
  for (const bad of [
    { draw: 'invalid' },
    { finalLegs: 3 },
    { shield: 1 },
    { playoffs: 8 },
    { conferenceLegs: 0 },
    { finals: 'other' },
  ]) {
    assert.equal(readOptions({ ...defaults, ...bad }), null);
  }
  assert.deepEqual(readOptions({ ...defaults, published: {} }), defaults);
  const draw = sample(defaults);
  assert.ok(!validDraw(defaults, draw, draw.seeds.slice(1)));
  draw.groups[0][0] = draw.groups[1][0];
  assert.ok(!validDraw(defaults, draw, draw.seeds));
  assert.throws(() => drawGroups(defaults, draw.seeds.slice(1)));
});

for (const draw of ['balanced', 'wildcard', 'classic']) {
  test(draw + ' pots, byes, home balance and reversed fixtures', () => {
    const c = { ...defaults, draw };
    const d = sample(c);
    assert.ok(validDraw(c, d, seeds(c)));
    const { size, first } = plan(c);
    assert.equal(first, size === 8 ? 112 : 144);
    const games = competition(c, d, []).phases[0].games;
    assert.equal(games.length, first);
    const pairs = new Set();
    for (const group of d.groups) {
      if (draw === 'wildcard') assert.equal(group.filter((x) => d.seeds.indexOf(x) >= 32).length, 1);
      for (const id of group) {
        const mine = games.filter((g) => [g.home_participant_id, g.away_participant_id].includes(id));
        assert.equal(mine.length, size - 1);
        assert.equal(new Set(mine.map((g) => g.matchday)).size, size - 1);
        const home = mine.filter((g) => g.home_participant_id === id).length;
        assert.ok(Math.abs(home * 2 - (size - 1)) <= 1);
        for (const g of mine) {
          assert.ok(group.includes(g.home_participant_id) && group.includes(g.away_participant_id));
          pairs.add([g.home_participant_id, g.away_participant_id].sort().join(':'));
        }
      }
    }
    assert.equal(pairs.size, first);
    const both = competition({ ...c, conferenceLegs: 2 }, d, []).phases[0].games;
    assert.equal(both.length, first * 2);
    assert.ok(
      games.every((g) =>
        both.some(
          (m) =>
            m.home_participant_id === g.away_participant_id &&
            m.away_participant_id === g.home_participant_id &&
            m.matchday > g.matchday,
        ),
      ),
    );
  });
}

test('every conference configuration projects the right fixture count, qualifiers and champions', () => {
  for (const draw of ['balanced', 'wildcard', 'classic'])
    for (const conferenceLegs of [1, 2])
      for (const shield of ['off', 'seventh', 'both'])
        for (const finals of ['knockout', 'league'])
          for (const playoffs of [2, 4])
            for (const finalLegs of [1, 2]) {
              const c = { draw, conferenceLegs, shield, finals, playoffs, finalLegs };
              const d = sample(c),
                p = plan(c),
                results = [];
              let state = competition(c, d, results);
              for (let round = 0; round < 5 && !state.champions.length; round++) {
                const phase = state.phases.at(-1);
                assert.ok(!phase.published);
                for (const g of phase.games) {
                  const m = result(g, g.leg === 2 ? 2 : g.leg, 0);
                  results.push(m);
                }
                state = competition(c, d, results);
              }
              assert.equal(results.length, p.total);
              assert.equal(state.champions.length, p.tiers.length);
              assert.equal(new Set(state.champions.map((x) => x.id)).size, p.tiers.length);
              for (const t of p.tiers) {
                const ids = new Set(
                  results
                    .filter((g) => g.section === t.name)
                    .flatMap((g) => [g.home_participant_id, g.away_participant_id]),
                );
                const expected = d.groups.flatMap((group) =>
                  group
                    .slice()
                    .sort((a, b) => d.seeds.indexOf(a) - d.seeds.indexOf(b))
                    .slice(t.start - 1, t.start - 1 + t.size / 4),
                );
                assert.deepEqual(ids, new Set(expected));
                assert.ok(ids.has(state.champions.find((w) => w.name === t.name).id));
              }
            }
});

test('a pending score blocks advancement, changed pairings and partial schedules fail closed', () => {
  const d = sample(defaults);
  const results = competition(defaults, d, []).phases[0].games.map((g) => result(g));
  results[0].status = 'disputed';
  assert.equal(competition(defaults, d, results).phases.length, 1);
  assert.throws(() => competition(defaults, d, results.slice(1)));
  results[0].status = 'walkover';
  assert.equal(competition(defaults, d, results).phases[1].round, 3);
  results[0].away_participant_id = 'other';
  assert.throws(() => competition(defaults, d, results));
});

test('a second leg can require penalties even when that leg has a winner', () => {
  const d = sample(defaults),
    results = competition(defaults, d, []).phases[0].games.map((g) => result(g));
  const phase = competition(defaults, d, results).phases[1];
  const [a, b] = phase.games;
  b.result = result(b, 2, 0);
  assert.throws(() => resolveScore(phase, b, b.result), /first leg/);
  a.result = result(a, 2, 0);
  assert.throws(() => resolveScore(phase, b, b.result), /penalty/);
  const score = { ...b.result, home_pens: 3, away_pens: 4 };
  assert.equal(resolveScore(phase, b, score).winner_participant_id, b.away_participant_id);
  assert.equal(aggregate(score, a.result).winner, a.home_participant_id);
  assert.throws(() => resolveScore(phase, b, { ...score, home_score: 1 }), /only/);
  assert.throws(() => resolveScore(phase, b, { ...score, home_pens: -1 }));
  assert.equal(aggregate(result(b, 1, 0), a.result).winner, a.home_participant_id);
});

test('automatic pots order by points then registration and manual slots survive roster changes', () => {
  const players = [
    { id: 'first', points: 50 },
    { id: 'second', points: 100 },
    { id: 'third', points: 100 },
    { id: 'late', points: 0 },
  ];
  const ids = (mode, draft) => potSlots(players, 6, mode, draft).map((p) => p?.id ?? null);
  assert.deepEqual(ids('auto'), ['second', 'third', 'first', 'late', null, null]);
  const draft = ['first', null, 'removed', null, 'third', 'second'];
  assert.deepEqual(ids('manual', draft), ['first', 'late', null, null, 'third', 'second']);
  assert.equal(validSlots(ids('manual', draft), 6, players), true);
  assert.equal(validSlots(draft, 6, players), false);
  assert.equal(validSlots(['first', 'first', null, null, 'second', 'third'], 6, players), false);
  assert.equal(validSlots(ids('auto'), 4, players), false);
  assert.equal(readOptions({ ...defaults, potMode: 'bad' }), null);
  const { potMode, ...older } = defaults;
  assert.equal(readOptions(older).potMode, 'manual');
});

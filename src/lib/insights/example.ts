import type { Entry } from './engine';

// A reproducible, fictional history. Never append these entries to localStorage.
function buildExamples() {
  let seed = 24;
  function draw(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }
  const rivals = [
    'Rovers',
    'Kites',
    'United',
    'Racing',
    'Tigers',
    'Athletic',
    'Port',
    'Falcons',
    'Lions',
    'Stars',
  ];
  function time(i: number) {
    const at = Date.UTC(2026, 4, i + 1, 12);
    return { at, playedOn: new Date(at).toISOString().slice(0, 10) };
  }
  const solo: Entry[] = Array.from({ length: 100 }, (_, i) => {
    const shots = 7 + draw(10),
      otherShots = 6 + draw(10);
    const rate = [0.42, 0.5, 0.44, 0.55, 0.51, 0.56, 0.5, 0.58, 0.47, 0.64][Math.floor(i / 10)];
    const onTarget = Math.round(shots * rate) + draw(3) - 1;
    const theirs = Math.round(otherShots * 0.51) + draw(3) - 1;
    const goals = draw(Math.min(6, onTarget + 1));
    const conceded = draw(Math.min(5, theirs + 1));
    const possession = 38 + draw(29);
    const passes = possession * 2 + draw(47);
    const attempted = (100 - possession) * 2 + draw(47);
    const self = draw(2);
    const pair = <T>(me: T, rival: T) => (self === 0 ? [me, rival] : [rival, me]);
    return {
      ...time(i),
      self,
      data: {
        mode: '1v1',
        scope: 'teams',
        names: pair('Atlas', rivals[draw(rivals.length)]),
        score: pair(goals, conceded),
        stats: {
          possession: pair(possession, 100 - possession),
          shots: pair(shots, otherShots),
          onTarget: pair(onTarget, theirs),
          passes: pair(passes, attempted),
          completed: pair(
            Math.round(passes * (0.74 + draw(14) / 100 + i * 0.0005)),
            Math.round(attempted * (0.72 + draw(18) / 100)),
          ),
          interceptions: pair(6 + draw(12), 7 + draw(10)),
          tackles: pair(3 + draw(10), 3 + draw(10)),
          saves: pair(theirs - conceded, onTarget - goals),
        },
      },
    };
  });
  const coop: Entry[] = Array.from({ length: 30 }, (_, i) => {
    const shots = [2 + draw(4), 2 + draw(5), 2 + draw(4)];
    const passes = [25 + draw(25), 38 + draw(28), 25 + draw(35)];
    const onTarget = shots.map((n) => draw(n + 1));
    const goals = onTarget.map((n) => draw(Math.min(3, n + 1)));
    const total = goals.reduce((a, b) => a + b, 0);
    return {
      ...time(i * 3),
      self: 1,
      data: {
        mode: 'Co-op',
        scope: 'players',
        names: ['Kavi', 'Atlas', 'Avi'],
        score: [total, draw(5)],
        stats: {
          shots,
          onTarget,
          goals,
          assists: [draw(goals[1] + 1), draw(goals[2] + 1), draw(goals[0] + 1)],
          passes,
          completed: passes.map((n) => Math.round(n * (0.7 + draw(16) / 100 + i * 0.004))),
          interceptions: [3 + draw(4), 2 + draw(6), 3 + draw(6)],
          tackles: [draw(6), draw(7), draw(6)],
        },
      },
    };
  });
  return [...solo, ...coop];
}

export const atlas = buildExamples();

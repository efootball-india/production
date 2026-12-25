import type { Entry } from '../insights/engine';

// A repeatable draw makes the downloaded images and answer key identical on every device.
function season() {
  let seed = 80421;
  function draw(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }
  function hits(count: number, p: number) {
    let n = 0;
    for (let i = 0; i < count; i++) if (draw(100) < p) n++;
    return n;
  }
  const rivals = [
    'Vale FC',
    'Orion',
    'Falcons',
    'Comets',
    'Northport',
    'United',
    'Tigers',
    'Rovers',
    'Harbour',
    'Kings',
    'Nomads',
    'Athletic',
    'Metro',
    'Phoenix',
    'Racing',
    'Forest',
  ];
  function side(possession: number, form: number) {
    const shots = Math.max(1, 1 + draw(9) + draw(8) + Math.round((possession - 50) / 6));
    const target = hits(shots, 39 + draw(28) + form);
    const goals = hits(target, 22 + draw(20) + form);
    const passes = Math.round(possession * (1.35 + draw(125) / 100)) + draw(15);
    const completed = hits(passes, 70 + draw(18) + form);
    const fouls = hits(8, 22);
    const offsides = hits(7, 13);
    return { shots, target, goals, passes, completed, fouls, offsides };
  }
  return Array.from({ length: 50 }, (_, i): Entry => {
    const possession = 30 + draw(22) + draw(21);
    const a = side(possession, Math.floor(i / 10)),
      b = side(100 - possession, 0);
    const self = draw(2);
    const pair = <T>(mine: T, rival: T) => (self === 0 ? [mine, rival] : [rival, mine]);
    const at = Date.UTC(2026, 0, 1 + Math.floor(i / 2), 12 + (i % 2));
    return {
      at,
      playedOn: new Date(at).toISOString().slice(0, 10),
      self,
      minutes: 10,
      data: {
        mode: '1v1',
        scope: 'teams',
        names: pair('Atlas FC', rivals[draw(rivals.length)]),
        score: pair(a.goals, b.goals),
        stats: {
          possession: pair(possession, 100 - possession),
          shots: pair(a.shots, b.shots),
          onTarget: pair(a.target, b.target),
          fouls: pair(a.fouls, b.fouls),
          offsides: pair(a.offsides, b.offsides),
          corners: pair(hits(a.shots + 3, 20), hits(b.shots + 3, 20)),
          freeKicks: pair(b.fouls + b.offsides, a.fouls + a.offsides),
          passes: pair(a.passes, b.passes),
          completed: pair(a.completed, b.completed),
          crosses: pair(hits(12, draw(48)), hits(12, draw(48))),
          interceptions: pair(hits(b.passes - b.completed, 50), hits(a.passes - a.completed, 50)),
          tackles: pair(1 + hits(17, 36), 1 + hits(17, 36)),
          saves: pair(b.target - b.goals, a.target - a.goals),
        },
      },
    };
  });
}
export const fixtures = season();

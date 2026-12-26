// A conference tournament uses the existing groups_knockout format and settings JSON.
// The order of the participant IDs in seeds is the published tie-break order.
export type PotMode = 'auto' | 'manual';
export type SeedPlayer = { id: string; name: string; points: number };
export type ConferenceOptions = {
  potMode: PotMode;
  draw: 'balanced' | 'wildcard' | 'classic';
  shield: 'off' | 'seventh' | 'both';
  finals: 'knockout' | 'league';
  conferenceLegs: 1 | 2;
  finalLegs: 1 | 2;
  playoffs: 2 | 4;
};

export const defaults: ConferenceOptions = {
  potMode: 'auto',
  draw: 'balanced',
  shield: 'off',
  finals: 'knockout',
  conferenceLegs: 1,
  finalLegs: 2,
  playoffs: 4,
};
export const conferences = ['A', 'B', 'C', 'D'];
export type Draw = { seeds: string[]; groups: string[][] };
export type Conference = ConferenceOptions & { published?: Draw };

export function readOptions(value: unknown): ConferenceOptions | null {
  if (!value || typeof value !== 'object') return null;
  const {
    potMode = 'manual',
    draw,
    shield,
    finals,
    conferenceLegs,
    finalLegs,
    playoffs,
  } = value as ConferenceOptions;
  if (
    !['auto', 'manual'].includes(potMode) ||
    !['balanced', 'wildcard', 'classic'].includes(draw) ||
    !['off', 'seventh', 'both'].includes(shield) ||
    !['knockout', 'league'].includes(finals) ||
    ![1, 2].includes(conferenceLegs) ||
    ![1, 2].includes(finalLegs) ||
    ![2, 4].includes(playoffs)
  )
    return null;
  return { potMode, draw, shield, finals, conferenceLegs, finalLegs, playoffs };
}

export function conferenceOf(settings: unknown): Conference | null {
  const value = (settings as { conference?: Conference } | null)?.conference;
  const options = readOptions(value);
  return options ? { ...options, published: value?.published } : null;
}

export function divisions(c: ConferenceOptions) {
  const names = ['Apex League', 'Championship', 'Challengers'];
  if (c.shield !== 'off') names.push('Shield Cup');
  return names.map((name, i) => {
    const size = i === 3 && c.shield === 'seventh' ? 4 : 8;
    const start = 2 * i + 1;
    const playoffSize = c.finals === 'league' ? c.playoffs : size;
    const leagueGames = c.finals === 'league' ? (size * (size - 1)) / 2 : 0;
    const games = leagueGames + (playoffSize - 2) * (c.finals === 'league' ? 1 : 2) + c.finalLegs;
    return { name, size, start, places: size === 8 ? start + '–' + (start + 1) : '7', games };
  });
}

export function plan(c: ConferenceOptions) {
  const size = c.draw === 'classic' ? 8 : 9;
  const pots =
    c.draw === 'balanced' ? [9, 9, 9, 9] : c.draw === 'classic' ? [8, 8, 8, 8] : [8, 8, 8, 8, 4];
  const tiers = divisions(c);
  const games = (size - 1) * c.conferenceLegs;
  const first = games * size * 2;
  return {
    size,
    capacity: 4 * size,
    pots,
    tiers,
    games,
    first,
    total: tiers.reduce((sum, t) => sum + t.games, first),
    out: size * 4 - tiers.reduce((sum, t) => sum + t.size, 0),
  };
}

// Players arrive in registration order. A stable sort preserves that order on equal points.
export function potSlots(players: SeedPlayer[], capacity: number, mode: PotMode, draft: unknown = []) {
  const slots: Array<SeedPlayer | null> = Array(capacity).fill(null);
  const remaining = new Map(players.map((p) => [p.id, p]));
  if (mode === 'manual' && Array.isArray(draft)) {
    draft.slice(0, capacity).forEach((id, i) => {
      const player = remaining.get(id);
      if (player) {
        slots[i] = player;
        remaining.delete(id);
      }
    });
  }
  const queue = [...remaining.values()];
  if (mode === 'auto') queue.sort((a, b) => b.points - a.points);
  return slots.map((p) => p ?? queue.shift() ?? null);
}

export function validSlots(
  slots: unknown,
  capacity: number,
  players: { id: string }[],
): slots is (string | null)[] {
  if (!Array.isArray(slots) || slots.length !== capacity) return false;
  const ids = slots.filter((id) => id !== null);
  return (
    ids.length === players.length &&
    new Set(ids).size === ids.length &&
    players.every((p) => ids.includes(p.id))
  );
}

function shuffled<T>(list: T[], random: () => number) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function drawGroups(c: ConferenceOptions, seeds: string[], random = Math.random): Draw {
  const { pots, capacity } = plan(c);
  if (seeds.length !== capacity || new Set(seeds).size !== capacity)
    throw new Error('Incomplete seed list');
  const groups = conferences.map((): string[] => []);
  const extras = shuffled(groups, random);
  let at = 0;
  pots.forEach((count, i) => {
    const pot = shuffled(seeds.slice(at, at + count), random);
    at += count;
    pot.forEach((id, j) => (j === 8 ? extras[i] : groups[j % 4]).push(id));
  });
  return { seeds, groups };
}

export function validDraw(c: ConferenceOptions, draw: Draw, roster: string[]) {
  const { capacity, size, pots } = plan(c);
  if (!Array.isArray(draw?.groups) || draw.groups.length !== 4 || !Array.isArray(draw.seeds))
    return false;
  const ids = new Set(roster);
  if (
    ids.size !== capacity ||
    draw.seeds.length !== capacity ||
    new Set(draw.seeds).size !== capacity ||
    draw.seeds.some((id) => !ids.has(id)) ||
    new Set(draw.groups.flat()).size !== capacity
  )
    return false;
  return draw.groups.every((group) => {
    if (!Array.isArray(group) || group.length !== size || group.some((id) => !ids.has(id))) return false;
    let at = 0;
    return pots.every((count) => {
      const pot = draw.seeds.slice(at, at + count);
      at += count;
      return group.filter((id) => pot.includes(id)).length >= Math.floor(count / 4);
    });
  });
}

export type Fixture = {
  round: number;
  match_number_in_round: number;
  matchday: number | null;
  home_participant_id: string;
  away_participant_id: string;
};
export type Result = Fixture & {
  id: string;
  status: string;
  home_score: number | null;
  away_score: number | null;
  home_pens: number | null;
  away_pens: number | null;
};
export type Game = Fixture & { section: string; leg: number; result?: Result };
export const complete = (m?: Result): m is Result =>
  !!m && ['completed', 'walkover'].includes(m.status) && m.home_score != null && m.away_score != null;

export function table(ids: string[], games: Game[], seeds: string[]) {
  const rows = ids.map((id) => ({
    id,
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    gf: 0,
    ga: 0,
    gd: 0,
    points: 0,
  }));
  for (const { result: m } of games) {
    if (!complete(m)) continue;
    const h = rows.find((r) => r.id === m.home_participant_id)!;
    const a = rows.find((r) => r.id === m.away_participant_id)!;
    h.played++;
    a.played++;
    h.gf += m.home_score!;
    a.ga += m.home_score!;
    a.gf += m.away_score!;
    h.ga += m.away_score!;
    h.gd = h.gf - h.ga;
    a.gd = a.gf - a.ga;
    if (m.home_score === m.away_score) {
      h.draws++;
      a.draws++;
      h.points++;
      a.points++;
    } else {
      const [winner, loser] = m.home_score! > m.away_score! ? [h, a] : [a, h];
      winner.wins++;
      winner.points += 3;
      loser.losses++;
    }
  }
  return rows.sort(
    (a, b) =>
      b.points - a.points || b.gd - a.gd || b.gf - a.gf || seeds.indexOf(a.id) - seeds.indexOf(b.id),
  );
}

// Circle method. A dummy opponent gives everyone one bye with an odd field.
function roundRobin(ids: string[], legs: number) {
  const wheel = [...ids];
  if (wheel.length % 2) wheel.unshift('');
  const games: { home: string; away: string; day: number }[] = [];
  for (let d = 0; d < wheel.length - 1; d++) {
    for (let i = 0; i < wheel.length / 2; i++) {
      const a = wheel[i],
        b = wheel[wheel.length - 1 - i];
      if (!a || !b) continue;
      const [home, away] = (i === 0 ? d : i) % 2 ? [b, a] : [a, b];
      games.push({ home, away, day: d + 1 });
      if (legs === 2) games.push({ home: away, away: home, day: d + wheel.length });
    }
    wheel.splice(1, 0, wheel.pop()!);
  }
  return games.sort((a, b) => a.day - b.day);
}

export function aggregate(m: Result, first?: Result) {
  const home = m.home_score! + (first?.away_score ?? 0);
  const away = m.away_score! + (first?.home_score ?? 0);
  const difference = home - away || (m.home_pens ?? 0) - (m.away_pens ?? 0);
  return {
    home,
    away,
    winner: difference === 0 ? null : difference > 0 ? m.home_participant_id : m.away_participant_id,
  };
}

export type Phase = { round: number; name: string; games: Game[]; published: boolean };
export function competition(c: ConferenceOptions, draw: Draw, results: Result[]) {
  const phases: Phase[] = [];
  const tables: { name: string; rows: ReturnType<typeof table>; league: boolean }[] = [];
  const champions: { name: string; id: string }[] = [];
  const tiers = divisions(c);
  const state = { phases, tables, champions };
  // Each phase has stable numbered slots. Never advance from a partial or stale schedule.
  function publishable(round: number, name: string, games: Game[]) {
    const rows = results.filter((r) => r.round === round);
    for (const [i, g] of games.entries()) {
      g.match_number_in_round = i + 1;
      const result = rows.find((r) => r.match_number_in_round === i + 1);
      if (
        rows.length &&
        (!result ||
          result.home_participant_id !== g.home_participant_id ||
          result.away_participant_id !== g.away_participant_id ||
          result.matchday !== g.matchday)
      )
        throw new Error('Fixture list does not match the published draw.');
      g.result = result;
    }
    if (rows.length > games.length) throw new Error('Unexpected fixtures in this round.');
    phases.push({ round, name, games, published: rows.length > 0 });
    return games.every((g) => complete(g.result));
  }
  function pools(groups: string[][], league: boolean) {
    const round = league ? 2 : 1;
    const names = groups.map((_, i) => (league ? tiers[i].name : 'Conference ' + conferences[i]));
    const games = groups.flatMap((ids, i) =>
      roundRobin(ids, league ? 1 : c.conferenceLegs).map(({ home, away, day }) => ({
        section: names[i],
        round,
        leg: 0,
        matchday: day,
        match_number_in_round: 0,
        home_participant_id: home,
        away_participant_id: away,
      })),
    );
    const finished = publishable(round, league ? 'League stage' : 'Conferences', games);
    const standings = groups.map((ids, i) => {
      const rows = table(
        ids,
        games.filter((g) => g.section === names[i]),
        draw.seeds,
      );
      tables.push({ name: names[i], rows, league });
      return rows.map((r) => r.id);
    });
    return finished ? standings : null;
  }
  const standings = pools(draw.groups, false);
  if (!standings) return state;
  // Opposite halves keep conference rivals apart until the final.
  let fields = tiers.map(({ start, size }) => {
    const [a, b, c, d] = standings.map((group) => group.slice(start - 1, start - 1 + size / 4));
    return size === 4 ? [a[0], b[0], c[0], d[0]] : [a[0], b[1], c[0], d[1], b[0], a[1], d[0], c[1]];
  });
  if (c.finals === 'league') {
    const leagues = pools(fields, true);
    if (!leagues) return state;
    fields = leagues.map(([one, two, three, four]) =>
      c.playoffs === 2 ? [one, two] : [one, four, two, three],
    );
  }
  for (const [round, count, name] of [
    [3, 8, 'Quarter-finals'],
    [4, 4, 'Semi-finals'],
    [5, 2, 'Finals'],
  ] as const) {
    const games: Game[] = [];
    const legs = count === 2 ? c.finalLegs : c.finals === 'knockout' ? 2 : 1;
    fields.forEach((field, i) => {
      if (field.length !== count) return;
      for (let j = 0; j < count; j += 2) {
        for (let leg = 1; leg <= legs; leg++) {
          const [home, away] = leg === legs ? [field[j], field[j + 1]] : [field[j + 1], field[j]];
          games.push({
            round,
            section: tiers[i].name,
            leg,
            matchday: null,
            match_number_in_round: 0,
            home_participant_id: home,
            away_participant_id: away,
          });
        }
      }
    });
    if (!games.length) continue;
    if (!publishable(round, name, games)) return state;
    fields = fields.map((field, i) => {
      if (field.length !== count) return field;
      const ties = games.filter((g) => g.section === tiers[i].name);
      const winners: string[] = [];
      for (let j = legs - 1; j < ties.length; j += legs) {
        const { winner } = aggregate(ties[j].result!, legs === 2 ? ties[j - 1].result : undefined);
        if (!winner) throw new Error('A tied knockout needs penalties.');
        winners.push(winner);
      }
      return winners;
    });
  }
  tiers.forEach((tier, i) => champions.push({ name: tier.name, id: fields[i][0] }));
  return state;
}

// A single leg can finish level. Only the deciding match can need a shootout.
export function resolveScore(
  phase: Phase,
  game: Game,
  score: Pick<Result, 'home_score' | 'away_score' | 'home_pens' | 'away_pens'>,
) {
  const { home_score: h, away_score: a, home_pens: hp, away_pens: ap } = score;
  const valid = (n: number | null) => n !== null && Number.isInteger(n) && n >= 0 && n <= 99;
  if (!valid(h) || !valid(a)) throw new Error('Enter both scores from 0 to 99.');
  const at = phase.games.indexOf(game);
  const first = game.leg === 2 ? phase.games[at - 1]?.result : undefined;
  if (game.leg === 2 && !complete(first)) throw new Error('Record the first leg first.');
  const deciding = game.leg > 0 && !(game.leg === 1 && phase.games[at + 1]?.leg === 2);
  const result = aggregate({ ...game.result!, ...score, home_pens: null, away_pens: null }, first);
  const shootout = deciding && !result.winner;
  if (shootout && (!valid(hp) || !valid(ap) || hp === ap))
    throw new Error('Level tie. Enter a decisive penalty score.');
  if (!shootout && (hp !== null || ap !== null))
    throw new Error('Penalties only apply when the tie finishes level.');
  const winner = shootout
    ? hp! > ap!
      ? game.home_participant_id
      : game.away_participant_id
    : h === a
      ? null
      : h! > a!
        ? game.home_participant_id
        : game.away_participant_id;
  return { ...score, winner_participant_id: winner, decided_by: shootout ? 'penalties' : 'regulation' };
}

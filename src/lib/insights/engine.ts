import type { Key, Report } from '../scan/report';

export type Mode = NonNullable<Report['mode']>;
export type Entry = { at: number; data: Report; self: number; playedOn: string; minutes?: number };
export type Metric = {
  id: string;
  label: string;
  value: number;
  unit: '%' | '';
  n: number;
  detail: string;
  recent: number | null;
  prior: number | null;
  recentN: number;
  priorN: number;
};
export type Insight = { title: string; body: string };

const WINDOW = 10;
// A display guard against highlighting a handful of games, not a significance test.
const MIN_SAMPLE = 5;
const round = (x: number) => Math.round(x * 10) / 10;
const games = (n: number) => n + (n === 1 ? ' match' : ' matches');

function validDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

// The caller supplies reviewed matches. Never guess whose column it is from a display name.
export function eligible(entries: readonly Entry[], mode: Mode): Entry[] {
  return entries
    .filter(
      ({ data, self, playedOn, at }) =>
        data?.mode === mode &&
        Array.isArray(data.names) &&
        data.stats &&
        (mode === '1v1'
          ? data.scope === 'teams' && data.names.length === 2
          : data.scope === 'players' && data.names.length <= 6) &&
        Number.isInteger(self) &&
        self >= 0 &&
        self < data.names.length &&
        Number.isFinite(at) &&
        validDay(playedOn),
    )
    .sort((a, b) => a.playedOn.localeCompare(b.playedOn) || a.at - b.at);
}

type Field =
  | Key
  | 'win'
  | 'conceded'
  | 'shotsAgainst'
  | 'onTargetAgainst'
  | 'allShots'
  | 'opponentPasses';
type Match = Partial<Record<Field, number>> & { invalid?: boolean };
const ratings = new Set<Key>([
  'attack',
  'defence',
  'passing',
  'shooting',
  'teamwork',
  'movement',
  'positioning',
]);

function extract({ data, self }: Entry): Match {
  const m: Match = {};
  const solo = data.mode === '1v1';
  const read = (key: Key | 'score', column = self) => {
    const row = key === 'score' ? data.score : data.stats[key];
    const value = row?.[column];
    if (value == null) return undefined;
    const max =
      key === 'score' || key === 'goals' ? 99 : key === 'possession' || ratings.has(key) ? 100 : 9999;
    if (
      !Array.isArray(row) ||
      row.length !== data.names.length ||
      !Number.isFinite(value) ||
      (key !== 'rating' && !Number.isInteger(value)) ||
      value < 0 ||
      value > max
    ) {
      m.invalid = true;
      return undefined;
    }
    return value;
  };
  for (const key of playerFields) {
    if (key !== 'goals' || !solo) m[key] = read(key);
  }
  if (solo) {
    const other = 1 - self;
    const goals = read('score'),
      conceded = read('score', other);
    const mine = read('goals'),
      theirs = read('goals', other);
    if (
      (goals != null && mine != null && goals !== mine) ||
      (conceded != null && theirs != null && conceded !== theirs)
    ) {
      m.invalid = true;
    } else {
      m.goals = goals ?? mine;
      m.conceded = conceded ?? theirs;
      // Only a complete score can establish an outcome.
      if (goals != null && conceded != null) m.win = Number(goals > conceded);
    }
    m.shotsAgainst = read('shots', other);
    m.onTargetAgainst = read('onTarget', other);
    m.opponentPasses = read('passes', other);
    const opponentCompleted = read('completed', other);
    if (m.opponentPasses != null && opponentCompleted != null && opponentCompleted > m.opponentPasses) {
      delete m.opponentPasses;
      m.invalid = true;
    }
    const opponentPossession = read('possession', other);
    if (
      m.possession != null &&
      opponentPossession != null &&
      m.possession + opponentPossession !== 100
    ) {
      delete m.possession;
      m.invalid = true;
    }
  }
  for (const [part, total] of [
    ['onTarget', 'shots'],
    ['completed', 'passes'],
    ['onTargetAgainst', 'shotsAgainst'],
  ] as const) {
    if (m[part] != null && m[total] != null && m[part]! > m[total]!) {
      delete m[part];
      delete m[total];
      m.invalid = true;
    }
  }
  if (m.shots != null && m.shotsAgainst != null) m.allShots = m.shots + m.shotsAgainst;
  return m;
}

type Definition = {
  id: string;
  label: string;
  field: Field;
  denominator?: Field;
  perHundred?: boolean;
  question: RegExp;
};

// These definitions drive both the overview and answers. Each ratio uses paired rows only.
const definitions: Definition[] = [
  {
    id: 'winRate',
    label: 'Win rate',
    field: 'win',
    question:
      /\b(win|wins|winning|won|loss|losses|lose|lost|draw|draws|drew|record|results?|form|wdl)\b/,
  },
  {
    id: 'accuracy',
    label: 'Shot accuracy',
    field: 'onTarget',
    denominator: 'shots',
    question:
      /\b(shot accuracy|shooting accuracy|accuracy of (?:my )?shots|accurate (?:are|were|is|was) (?:my )?(?:shots|shooting)|shooting|shot percentage)\b/,
  },
  {
    id: 'passing',
    label: 'Pass completion',
    field: 'completed',
    denominator: 'passes',
    question:
      /\b(pass accuracy|passing accuracy|pass completion|passing|accurate (?:are|were|is|was) (?:my )?passes|accuracy of (?:my )?passes)\b/,
  },
  {
    id: 'conversion',
    label: 'Goals per shot',
    field: 'goals',
    denominator: 'shots',
    question: /\b(conversion|convert|converted|finishing|goals? per shot)\b/,
  },
  {
    id: 'goals',
    label: 'Goals per match',
    field: 'goals',
    question: /\b(goals?|score|scored|scoring)\b/,
  },
  { id: 'assists', label: 'Assists per match', field: 'assists', question: /\bassists?\b/ },
  {
    id: 'conceded',
    label: 'Goals conceded per match',
    field: 'conceded',
    question: /\b(concede|conceded|conceding|goals against|goals allowed)\b/,
  },
  { id: 'shots', label: 'Shots per match', field: 'shots', question: /\bshots?\b/ },
  {
    id: 'onTarget',
    label: 'Shots on target per match',
    field: 'onTarget',
    question: /\b(on target|shots? on goal|sot)\b/,
  },
  { id: 'possession', label: 'Average possession', field: 'possession', question: /\bpossession\b/ },
  {
    id: 'interceptions',
    label: 'Interceptions per match',
    field: 'interceptions',
    question: /\b(interceptions?|intercept|intercepted)\b/,
  },
  { id: 'passes', label: 'Passes per match', field: 'passes', question: /\bpasses\b/ },
  {
    id: 'completed',
    label: 'Completed passes per match',
    field: 'completed',
    question: /\b(completed passes|successful passes|passes completed|passes did i complete)\b/,
  },
  { id: 'tackles', label: 'Tackles per match', field: 'tackles', question: /\btackles?\b/ },
  {
    id: 'shotsAgainst',
    label: 'Shots faced per match',
    field: 'shotsAgainst',
    question: /\bshots? (?:against|faced|allowed|conceded)\b/,
  },
  {
    id: 'onTargetAgainst',
    label: 'Shots on target faced per match',
    field: 'onTargetAgainst',
    question: /\bon target (?:against|faced|allowed|conceded)\b/,
  },
  { id: 'saves', label: 'Saves per match', field: 'saves', question: /\bsaves?\b/ },
  { id: 'fouls', label: 'Fouls per match', field: 'fouls', question: /\bfouls?\b/ },
  { id: 'corners', label: 'Corners per match', field: 'corners', question: /\bcorners?\b/ },
  { id: 'dribbles', label: 'Dribbles per match', field: 'dribbles', question: /\bdribbles?\b/ },
  { id: 'freeKicks', label: 'Free kicks per match', field: 'freeKicks', question: /\bfree kicks?\b/ },
  { id: 'offsides', label: 'Offsides per match', field: 'offsides', question: /\boffsides?\b/ },
  { id: 'crosses', label: 'Crosses per match', field: 'crosses', question: /\bcross(?:es)?\b/ },
  { id: 'blocks', label: 'Blocks per match', field: 'blocks', question: /\bblocks?\b/ },
  { id: 'clearances', label: 'Clearances per match', field: 'clearances', question: /\bclearances?\b/ },
  { id: 'rating', label: 'Average rating', field: 'rating', question: /\bratings?\b/ },
  { id: 'attack', label: 'Average attack rating', field: 'attack', question: /\battack(?:ing)?\b/ },
  {
    id: 'defence',
    label: 'Average defence rating',
    field: 'defence',
    question: /\b(defen[cs]e|defending)\b/,
  },
  { id: 'teamwork', label: 'Average teamwork rating', field: 'teamwork', question: /\bteamwork\b/ },
  {
    id: 'shootingRating',
    label: 'Average shooting rating',
    field: 'shooting',
    question: /\bshooting rating\b/,
  },
  {
    id: 'passingRating',
    label: 'Average passing rating',
    field: 'passing',
    question: /\bpassing rating\b/,
  },
  { id: 'movement', label: 'Average movement rating', field: 'movement', question: /\bmovement\b/ },
  {
    id: 'positioning',
    label: 'Average positioning rating',
    field: 'positioning',
    question: /\bpositioning\b/,
  },
  {
    id: 'shotShare',
    label: 'Shot share',
    field: 'shots',
    denominator: 'allShots',
    question: /\b(shot share|share of (?:all |the )?shots)\b/,
  },
  {
    id: 'shotsPer100',
    label: 'Shots per 100 passes',
    field: 'shots',
    denominator: 'passes',
    perHundred: true,
    question: /\bshots? per (?:100|hundred) passes\b/,
  },
  {
    id: 'interceptionsPer100',
    label: 'Interceptions per 100 opponent passes',
    field: 'interceptions',
    denominator: 'opponentPasses',
    perHundred: true,
    question: /\binterceptions? per (?:100|hundred) (?:opponent |opposing )?passes\b/,
  },
];

const playerFields = new Set(
  definitions
    .map((d) => d.field)
    .filter(
      (key): key is Key =>
        key !== 'win' && key !== 'conceded' && key !== 'shotsAgainst' && key !== 'onTargetAgainst',
    ),
);

function record(rows: Match[]) {
  let wins = 0,
    draws = 0,
    losses = 0;
  for (const r of rows) {
    if (r.win == null) continue;
    if (r.win) wins++;
    else if (r.goals === r.conceded) draws++;
    else losses++;
  }
  return wins + draws + losses ? { wins, draws, losses } : null;
}

function measure(rows: Match[], def: Definition) {
  const { field, denominator } = def;
  let total = 0,
    base = 0,
    n = 0;
  for (const row of rows) {
    const value = row[field];
    const divisor = denominator ? row[denominator] : 1;
    if (value == null || !divisor || (denominator && !def.perHundred && value > divisor)) continue;
    total += value;
    base += divisor;
    n++;
  }
  if (!n) return null;
  const fraction = !!denominator || field === 'win';
  const value = round(((fraction ? 100 : 1) * total) / base);
  const unit: Metric['unit'] = (fraction && !def.perHundred) || field === 'possession' ? '%' : '';
  const ends = field === 'win' ? record(rows) : null;
  let detail = round(total) + ' total';
  if (field === 'win' && ends) detail = ends.wins + 'W · ' + ends.draws + 'D · ' + ends.losses + 'L';
  else if (denominator === 'allShots') detail = total + ' of ' + base + ' attempts by both sides';
  else if (def.perHundred)
    detail =
      total +
      ' ' +
      field +
      ' alongside ' +
      base +
      (denominator === 'opponentPasses' ? ' opponent passes' : ' passes');
  else if (denominator)
    detail =
      total +
      (field === 'goals' ? (total === 1 ? ' goal from ' : ' goals from ') : ' of ') +
      base +
      ' ' +
      (base === 1 ? (denominator === 'shots' ? 'shot' : 'pass') : denominator);
  else if (def.label.startsWith('Average')) detail = 'Mean';
  return { value, unit, n, detail: detail + ' across ' + games(n) };
}

function metricsFor(rows: Match[], window: number): Metric[] {
  const compare = window >= MIN_SAMPLE && rows.length >= window * 2;
  const latest = compare ? rows.slice(-window) : [];
  const earlier = compare ? rows.slice(-window * 2, -window) : [];
  return definitions.flatMap((def) => {
    const full = measure(rows, def);
    if (!full) return [];
    const current = measure(latest, def),
      previous = measure(earlier, def);
    const recentN = current?.n ?? 0,
      priorN = previous?.n ?? 0;
    const canCompare = recentN >= MIN_SAMPLE && priorN >= MIN_SAMPLE;
    return [
      {
        id: def.id,
        label: def.label,
        ...full,
        recent: canCompare ? current!.value : null,
        prior: canCompare ? previous!.value : null,
        recentN,
        priorN,
      },
    ];
  });
}

// Keep the score strip, opponent columns and charts on the same validation
// and ratio rules as the insight engine. Entries are already in playing order.
export function matchFacts(entry: Entry) {
  const m = extract(entry);
  const result: 'W' | 'L' | 'D' | null =
    m.win == null ? null : m.win ? 'W' : m.goals === m.conceded ? 'D' : 'L';
  return {
    entry,
    result,
    goals: m.goals,
    against: m.conceded,
    assists: m.assists,
  };
}

export function compareTeams(entries: readonly Entry[]) {
  const pairs = entries
    .filter(
      (e) =>
        e.data.mode === '1v1' &&
        e.data.scope === 'teams' &&
        e.data.names.length === 2 &&
        (e.self === 0 || e.self === 1),
    )
    .map((e) => ({
      mine: extract(e),
      rival: extract({ ...e, self: 1 - e.self }),
    }));
  return definitions.flatMap((def) => {
    // A stat must be available for both sides in the same match.
    const usable = pairs.filter((p) => measure([p.mine], def) && measure([p.rival], def));
    if (!usable.length) return [];
    const mine = measure(
      usable.map((p) => p.mine),
      def,
    )!;
    const rival = measure(
      usable.map((p) => p.rival),
      def,
    )!;
    return [
      {
        id: def.id,
        label: def.label,
        unit: mine.unit,
        n: usable.length,
        mine: mine.value,
        rival: rival.value,
      },
    ];
  });
}

export function metricSeries(entries: readonly Entry[]) {
  const blocks = [];
  const size = entries.length > 10 ? Math.ceil(entries.length / 10) : 1;
  for (let end = entries.length; end > 0; end -= size) {
    const first = Math.max(0, end - size);
    blocks.unshift({
      first,
      end,
      metrics: metricsFor(entries.slice(first, end).map(extract), WINDOW),
    });
  }
  return blocks;
}

export function metricForMatch(entry: Entry, id: string) {
  const def = definitions.find((d) => d.id === id);
  return def ? measure([extract(entry)], def) : null;
}

function describe(m: Metric) {
  return m.label + verb(m) + m.value + m.unit + ' (' + m.detail + ').';
}

function verb(m: Metric) {
  return m.label.includes(' per ') ? ' were ' : ' was ';
}

function comparison(m: Metric, window: number) {
  if (m.recent == null || m.prior == null) {
    return (
      'A comparison needs two sets of ' +
      games(window) +
      ' with at least ' +
      MIN_SAMPLE +
      ' usable values in each.'
    );
  }
  const difference = round(m.recent - m.prior);
  const change = !difference
    ? 'unchanged'
    : (difference > 0 ? 'up ' : 'down ') +
      Math.abs(difference) +
      (m.unit === '%' ? (Math.abs(difference) === 1 ? ' percentage point' : ' percentage points') : '');
  return (
    m.label +
    verb(m) +
    m.recent +
    m.unit +
    ' (' +
    m.recentN +
    ' of the last ' +
    window +
    ' matches), ' +
    change +
    ' from ' +
    m.prior +
    m.unit +
    ' (' +
    m.priorN +
    ' of the previous ' +
    window +
    ').'
  );
}

function trend(metrics: Metric[], window: number): Insight {
  // Use a fixed priority rather than cherry-picking the largest change among many tests.
  const available = metrics.filter((m) => m.recent != null);
  const signals = available.filter((m) => m.id !== 'winRate').slice(0, 2);
  const chosen = signals.length ? signals : available;
  return {
    title: 'Recent form',
    body: chosen.length
      ? chosen.map((m) => comparison(m, window)).join(' ')
      : 'Compare your latest ' +
        games(window) +
        ' with the previous ' +
        window +
        ' once both groups contain at least ' +
        MIN_SAMPLE +
        ' readings for the same stat.',
  };
}

// Wilson score interval with z = 1.96, for wins vs all other scored outcomes.
// Descriptive only. A repeated opponent or selective uploads break the iid model.
function uncertainty(rows: Match[]) {
  const scores = rows.filter((r) => r.win != null);
  const n = scores.length;
  if (!n) return 'A win-rate range needs complete 1v1 scores.';
  const p = scores.filter((r) => r.win).length / n;
  const z = 1.96;
  const center = p + (z * z) / (2 * n);
  const spread = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  const bound = (x: number) => round((100 * x) / (1 + (z * z) / n)) + '%';
  return (
    'You won ' +
    round(100 * p) +
    '% of ' +
    games(n) +
    ' with complete scores. The approximate 95% Wilson interval is ' +
    bound(center - spread) +
    ' to ' +
    bound(center + spread) +
    ', assuming independent matches of similar difficulty. Repeated opponents or selective uploads can make this misleading.'
  );
}

function possession(rows: Match[]) {
  const usable = rows.filter((r) => r.win != null && r.possession != null);
  const more = usable.filter((r) => r.possession! > 50);
  const less = usable.filter((r) => r.possession! < 50);
  const equal = usable.length - more.length - less.length;
  if (!usable.length)
    return 'This needs 1v1 matches with a final score and possession recorded together.';
  const rate = (group: Match[]) => {
    if (!group.length) return 'no matches';
    const won = group.filter((r) => r.win).length;
    return (
      won +
      (won === 1 ? ' win in ' : ' wins in ') +
      games(group.length) +
      ' (' +
      round((100 * won) / group.length) +
      '%)'
    );
  };
  const warning =
    Math.min(more.length, less.length) < MIN_SAMPLE
      ? 'There are too few matches in one group to interpret the difference.'
      : 'Opponents and the score during play can affect possession, so this comparison cannot establish cause.';
  return (
    'Above 50% possession, ' +
    rate(more) +
    '. Below 50%, ' +
    rate(less) +
    '. ' +
    (equal ? games(equal) + ' at 50% excluded. ' : '') +
    warning
  );
}

// Compare the same shots across full windows. The five-point threshold is an
// editorial filter on small movements, not proof that skill has changed.
function finishing(rows: Match[], metrics: Metric[], window: number) {
  const accuracy = metrics.find((m) => m.id === 'accuracy');
  const conversion = metrics.find((m) => m.id === 'conversion');
  if (
    !accuracy ||
    !conversion ||
    ![accuracy, conversion].every(
      (m) => m.recentN === window && m.priorN === window && m.recent != null && m.prior != null,
    )
  )
    return null;
  const paired = rows.slice(-2 * window);
  if (paired.some((r) => r.goals! > r.onTarget!)) return null;
  const summarize = (group: Match[], a: number, c: number) => {
    const sum = (field: 'goals' | 'onTarget' | 'shots') =>
      group.reduce((total, r) => total + r[field]!, 0);
    return (
      sum('onTarget') +
      ' of ' +
      sum('shots') +
      ' shots on target (' +
      a +
      '%), ' +
      sum('goals') +
      ' goals (' +
      c +
      '% of shots)'
    );
  };
  const current = summarize(paired.slice(window), accuracy.recent!, conversion.recent!);
  const previous = summarize(paired.slice(0, window), accuracy.prior!, conversion.prior!);
  const delta = round(conversion.recent! - conversion.prior!);
  const change = !delta
    ? 'held steady'
    : (delta > 0 ? 'rose' : 'fell') +
      ' by ' +
      Math.abs(delta) +
      ' percentage ' +
      (Math.abs(delta) === 1 ? 'point' : 'points');
  return {
    diverged: round(accuracy.recent! - accuracy.prior!) >= 5 && conversion.recent! <= conversion.prior!,
    title: 'Goals per shot ' + change,
    body:
      'In your last ' +
      games(window) +
      ', you had ' +
      current +
      '. In the previous ' +
      window +
      ', you had ' +
      previous +
      '.',
    drill:
      'Shot accuracy rose from ' +
      accuracy.prior +
      '% to ' +
      accuracy.recent +
      '%, and goals per shot ' +
      change +
      '.',
  };
}

const shotReview =
  'These totals cannot explain shot quality. For the next five matches, review shot locations and pressure from defenders. Track goals per shot alongside accuracy.';

function practice(metrics: Metric[], focus?: string): Insight {
  const drills: Record<string, string> = {
    accuracy:
      'For the next five matches, log whether each miss was under pressure. Compare on-target shots and total attempts with this baseline.',
    passing:
      'For the next five matches, note where failed passes happen. Compare completion and shot volume to check whether safer passes cost you chances.',
    onTargetAgainst:
      'For the next five matches, note where opponents get their shots on target. Compare attempts faced alongside goals conceded.',
    interceptions:
      'For the next five matches, review how often you keep the ball after an interception. The count alone cannot show that.',
    shots: 'Record shots on target alongside attempts for the next five matches to check shot accuracy.',
    assists:
      'For the next five matches, note passes that lead to shots, including shots teammates miss. Assists alone miss those chances.',
    conversion:
      'For the next five matches, note the position of each attempt. Compare goals per shot alongside shot volume.',
    tackles:
      'For the next five matches, review the outcome of tackles alongside fouls. A higher tackle count alone cannot show better defending.',
  };
  const target = new Map([
    ['passes', 'passing'],
    ['completed', 'passing'],
    ['onTarget', 'accuracy'],
    ['goals', 'conversion'],
    ['conceded', 'onTargetAgainst'],
  ]);
  const candidates = metrics.filter(
    (m) => m.n >= MIN_SAMPLE && drills[m.id] && (!focus || m.id === (target.get(focus) ?? focus)),
  );
  // Direction matters for accuracy and attempts allowed. More defensive actions need context.
  const selected = candidates.find(
    (m) =>
      m.recent != null &&
      m.prior != null &&
      ((['accuracy', 'passing', 'conversion'].includes(m.id) && round(m.prior - m.recent) >= 5) ||
        (m.id === 'onTargetAgainst' && m.recent - m.prior >= 1)),
  );
  const m = selected ?? candidates[0];
  const baseline = m && selected ? comparison(m, WINDOW) : m ? describe(m) : '';
  return {
    title: 'One thing to test',
    body: m
      ? baseline + ' ' + drills[m.id]
      : 'Keep the same stats visible for at least five matches. Include shots and shots on target, or passes and successful passes, to set a practice baseline.',
  };
}

function hasTies(entries: Entry[]) {
  return entries.some((r, i) => i > 0 && r.playedOn === entries[i - 1].playedOn);
}

const coopNote =
  'Co-op uses your player column only. The score does not identify your team, so results cannot be assigned.';
const tieNote = 'Matches on the same day are ordered by save time.';
const accuracyQuestion = 'How accurate were my shots in the last 10?';
const changeQuestion = 'What changed in my last 10 matches?';
const possessionQuestion = 'Do I win more with possession?';
const practiceQuestion = 'What should I work on?';

export function analyze(entries: readonly Entry[], mode: Mode) {
  const selected = eligible(entries, mode);
  const rows = selected.map(extract);
  const count = rows.length;
  const metrics = metricsFor(rows, WINDOW);
  const shooting = finishing(rows, metrics, WINDOW);
  const insights: Insight[] = [];
  const notes: string[] = [];
  if (mode === 'Co-op') notes.push(coopNote);
  else if (rows.some((r) => r.win != null))
    notes.push(
      'Results use the visible score. A tied score counts as a draw even if a shootout followed.',
    );
  if (count > 1) {
    const lengths = new Set(selected.map((s) => s.minutes));
    if (lengths.size > 1 || lengths.has(undefined))
      notes.push('Per-match counts can vary with game length. Check for missing or mixed durations.');
    else
      notes.push(
        'Scheduled match length · ' + selected[0].minutes + ' minutes. Extra time can affect totals.',
      );
    if (record(rows)) notes.push(uncertainty(rows));
  }
  if (hasTies(selected)) notes.push(tieNote);
  if (rows.some((r) => r.invalid))
    notes.push('Some inconsistent or out-of-range values were excluded. Check the original stats.');
  if (metrics.some((m) => m.n < count))
    notes.push(
      'Coverage varies by stat. Rates require a valid numerator and nonzero denominator in the same match.',
    );
  if (count && count < MIN_SAMPLE)
    notes.push('Very small sample. Treat these as individual observations.');
  if (count) {
    if (shooting?.diverged)
      insights.push({ title: 'Shot accuracy rose. ' + shooting.title + '.', body: shooting.body });
    else if (count >= WINDOW * 2 && metrics.some((m) => m.recent != null))
      insights.push(trend(metrics, WINDOW));
    else if (metrics.length)
      insights.push({ title: 'Your baseline', body: metrics.slice(0, 2).map(describe).join(' ') });
    if (
      rows.filter((r) => r.win != null && r.possession != null && r.possession > 50).length >=
        MIN_SAMPLE &&
      rows.filter((r) => r.win != null && r.possession != null && r.possession < 50).length >= MIN_SAMPLE
    ) {
      insights.push({ title: 'Possession and results', body: possession(rows) });
    }
    insights.push(
      shooting?.diverged ? { title: 'One thing to test', body: shotReview } : practice(metrics),
    );
  }
  const suggestions = [
    ...(count >= WINDOW * 2 ? [changeQuestion] : []),
    ...(shooting?.diverged
      ? ['Am I finishing better?']
      : metrics.some((m) => m.id === 'accuracy')
        ? [count >= 10 ? accuracyQuestion : 'How accurate were my shots?']
        : []),
    ...(mode === '1v1' ? [possessionQuestion] : ['How many assists do I average?']),
    practiceQuestion,
  ];
  return {
    count,
    from: selected[0]?.playedOn ?? null,
    to: selected[count - 1]?.playedOn ?? null,
    record: record(rows),
    metrics,
    insights,
    suggestions,
    notes,
  };
}

function intent(q: string) {
  const contextual = definitions.find(
    (d) => (d.perHundred || d.id === 'shotShare') && d.question.test(q),
  );
  if (contextual) return contextual;
  if (/\b(percent(?:age)?|fraction|share|rate|proportion)\b/.test(q)) {
    if (/\bon target\b/.test(q)) return definitions.find((d) => d.id === 'accuracy');
    if (/\bpasses?\b/.test(q)) return definitions.find((d) => d.id === 'passing');
  }
  const priority = [
    'onTargetAgainst',
    'shotsAgainst',
    'conceded',
    'conversion',
    'shootingRating',
    'passingRating',
    'accuracy',
    'onTarget',
    'completed',
    'passing',
    'attack',
    'defence',
    'teamwork',
    'movement',
    'positioning',
  ];
  const matches = definitions.filter((d) => d.question.test(q));
  const preferred = priority.map((id) => matches.find((d) => d.id === id)).find(Boolean);
  return preferred ?? matches[0];
}

function missing(def: Definition, mode: Mode) {
  if (mode === 'Co-op' && ['winRate', 'conceded', 'shotsAgainst', 'onTargetAgainst'].includes(def.id))
    return coopNote;
  const reasons: Record<string, string> = {
    winRate: 'Record both sides of the final score.',
    accuracy: 'Include shots and shots on target in the same match, with at least one attempt.',
    conversion: 'Include goals and a positive shot count in the same match.',
    passing: 'Include passes and successful passes in the same match, with at least one attempt.',
  };
  return (
    'No usable data for ' +
    def.label.toLowerCase() +
    '. ' +
    (reasons[def.id] ?? 'Check the selected column and the stat row when reviewing a scan.')
  );
}

const help =
  'I can answer questions about one recorded stat at a time, recent changes and possession versus wins. Try “What changed?” or “How accurate were my shots in the last 10?”';
const numberWords: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twenty: 20,
  fifty: 50,
  hundred: 100,
};

// Deliberately constrained local questions. Fall back instead of inventing absent event data.
export function ask(entries: readonly Entry[], mode: Mode, question: string): string {
  const q = question
    .toLowerCase()
    .trim()
    .replace(/[-–—]/g, ' ')
    .replace(/([^\d\s])\s*%/g, '$1 percent')
    .replace(/\s+/g, ' ');
  const whyScoring =
    /\bwhy\b/.test(q) &&
    /\b(scoring|score|goals?|finishing)\b/.test(q) &&
    /\b(accuracy|shots?|target)\b/.test(q);
  if (/\b(xg|expected goals?|shot quality|big chances?)\b/.test(q)) {
    return 'These scans lack the location, angle and context of each shot needed to estimate expected goals. Try asking about shot accuracy or goals per shot.';
  }
  if (/\b(formation|formations|tactic|tactics|lineup|strategy|game plan)\b|\b\d \d \d\b/.test(q)) {
    return 'The stats table lacks formations, tactical changes and matchups. It cannot show which setup beats another.';
  }
  if ((!whyScoring && /\bwhy\b/.test(q)) || /\b(cause|causes|caused|predict|will i|odds)\b/.test(q)) {
    return 'Match totals describe what happened. They cannot identify the cause or predict a future result. Try “What changed?”';
  }
  if ((mode !== 'Co-op' && /\bco ?op\b/.test(q)) || (mode !== '1v1' && /\b1v1\b/.test(q))) {
    return 'Switch the selected mode to ask about that history. Co-op and 1v1 are analyzed separately.';
  }
  const selected = eligible(entries, mode);
  if (!selected.length)
    return (
      'Save a reviewed ' +
      mode +
      ' match with the match date and your ' +
      (mode === 'Co-op' ? 'player column' : 'side') +
      ' first.'
    );
  const period = q.match(/\b(?:last|latest|recent|past) (\d+|[a-z]+)\b/);
  const requested = period ? Number(period[1]) || numberWords[period[1]] : null;
  const change =
    /\b(changed?|changes|trend|trends|improved|improving|improvement|declined|compare|progress|better|worse|over time)\b/.test(
      q,
    );
  const coaching = /\b(work on|practice|practise|focus|improve|tips|drills?|train)\b/.test(q);
  const last = requested ?? (period && /^(game|match)$/.test(period[1]) ? 1 : null);
  if (
    (period && (!last || !Number.isSafeInteger(last) || last < 1)) ||
    /\b(days?|weeks?|months?|years?|seasons?|yesterday|today|since|before|after|weekend|20\d\d|first|second half)\b/.test(
      q,
    )
  ) {
    return 'I can filter by match count. Try “How many goals did I score in my last 10 matches?”';
  }
  const byPossession =
    /\bpossession\b/.test(q) &&
    /\b(wins?|winning|won|results?|outcomes?|lose|lost|losses|matter|help)\b/.test(q);
  if (mode === 'Co-op' && /\b(with|without|paired|alongside|partner)\b/.test(q) && !byPossession)
    return 'Player columns alone cannot establish who was on your team. A partner comparison needs confirmed line-ups and comparable games both with and without that player.';
  const filters = byPossession
    ? q.replace(/(?:above|over|below|under|more than|less than|>|<)\s*50%(?= |$|\?)/g, '')
    : q.replace(/per (100|hundred) opponent passes/g, 'per 100 passes');
  if (
    /\b(opponents?|penalt(?:y|ies)|home|away|extra time|streak|clean sheets?|best|worst|most|least|median|maximum|minimum|rank|ranking|against \w+|more than|fewer than|at least|under \d+|over \d+|above \d+|below \d+)\b/.test(
      filters,
    ) ||
    (!byPossession && /\b(versus|vs)\b/.test(q)) ||
    /[<>%]/.test(filters) ||
    (!byPossession && /\b(when|if|with more|in wins|in losses|in draws)\b/.test(q))
  )
    return help;
  const def = intent(q);
  const compare = (change || whyScoring) && !byPossession && !coaching;
  const window = last ?? WINDOW;
  if (compare && window < MIN_SAMPLE)
    return 'Use at least ' + MIN_SAMPLE + ' matches per group for a comparison.';
  const span = compare ? 2 * window : last;
  if (span && span > selected.length)
    return (
      'You have ' + games(selected.length) + ' in ' + mode + '. This question needs ' + games(span) + '.'
    );
  const slice = span ? selected.slice(-span) : selected;
  const rows = slice.map(extract);
  const metrics = metricsFor(rows, window);
  const scope = mode + ' · ' + (span ? 'last ' : '') + games(rows.length) + '. ';
  const note = span && hasTies(selected.slice(-span - 1)) ? ' ' + tieNote : '';
  if (/\b(reliable|uncertainty|confidence|interval|how sure)\b/.test(q)) {
    if (byPossession || (def && def.id !== 'winRate'))
      return 'I can show uncertainty for overall win rate. Try “How reliable is my win rate?”';
    return mode === 'Co-op' ? coopNote : scope + uncertainty(rows) + note;
  }
  if (byPossession) return mode === 'Co-op' ? coopNote : scope + possession(rows) + note;
  if (mode === 'Co-op' && (def?.id === 'shotShare' || def?.id === 'interceptionsPer100'))
    return 'This needs the opposing team’s totals. A co-op player panel alone cannot supply them.';
  const shooting = finishing(rows, metrics, window);
  if (whyScoring || (compare && def?.id === 'conversion' && shooting)) {
    if (!shooting)
      return (
        'A finishing comparison needs shots, shots on target and goals together in both groups of ' +
        games(window) +
        '. The totals alone cannot explain why.'
      );
    return (
      scope +
      shooting.title +
      '. ' +
      shooting.body +
      (whyScoring ? ' ' + shotReview : ' A short comparison cannot establish a change in skill.') +
      note
    );
  }
  if (shooting?.diverged && coaching && !def)
    return (
      mode +
      ' · Last ' +
      games(window) +
      ' versus the previous ' +
      window +
      '. ' +
      shooting.drill +
      ' ' +
      shotReview +
      note
    );
  if (shooting?.diverged && compare && !def) return scope + shooting.drill + ' ' + shooting.body + note;
  if (coaching) return scope + practice(metrics, def?.id).body + note;
  if (def) {
    const m = metrics.find((metric) => metric.id === def.id);
    if (!m) return scope + missing(def, mode);
    const coverage =
      m.n < rows.length
        ? ' Only ' + m.n + ' of ' + rows.length + ' matches have usable data for this measure.'
        : '';
    return scope + (compare ? comparison(m, window) : describe(m) + coverage) + note;
  }
  if (compare) return scope + trend(metrics, window).body + note;
  if (/\b(summary|overview|how (?:am i|did i do)|performance)\b/.test(q) && metrics.length) {
    return scope + metrics.slice(0, 3).map(describe).join(' ') + note;
  }
  return help;
}

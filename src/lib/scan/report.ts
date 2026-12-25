// Match screens show values in columns, sometimes with the label in the middle.
// Keep missing data distinct from zero throughout recognition, editing and charting.
export const metrics = {
  goals: 'Goals',
  assists: 'Assists',
  possession: 'Possession',
  shots: 'Shots',
  onTarget: 'Shots on target',
  passes: 'Passes',
  completed: 'Successful passes',
  interceptions: 'Interceptions',
  tackles: 'Tackles',
  saves: 'Saves',
  fouls: 'Fouls',
  corners: 'Corner kicks',
  freeKicks: 'Free kicks',
  offsides: 'Offsides',
  crosses: 'Crosses',
  dribbles: 'Dribbles',
  blocks: 'Blocks',
  clearances: 'Clearances',
  rating: 'Rating',
  attack: 'Attacking',
  defence: 'Defending',
  passing: 'Passing',
  shooting: 'Shooting',
  teamwork: 'Teamwork',
  movement: 'Movement',
  positioning: 'Positioning',
} as const;
export type Key = keyof typeof metrics;
export type Value = number | null;
export type Report = {
  mode: '1v1' | 'Co-op' | null;
  scope: 'players' | 'teams';
  names: string[];
  score: Value[];
  stats: Partial<Record<Key, Value[]>>;
};
export const keys = Object.keys(metrics) as Key[];
const aliases: Partial<Record<Key, string[]>> = {
  possession: ['ball possession', 'possession %'],
  completed: ['passes completed', 'completed passes', 'accurate passes', 'passes successful'],
  onTarget: ['shots on goal', 'on target'],
  tackles: ['successful tackles'],
  corners: ['corners'],
  rating: ['player rating', 'evaluation', 'performance rating'],
  attack: ['attack', 'offence', 'offense'],
  defence: ['defence', 'defense', 'defending'],
  dribbles: ['successful dribbles'],
  interceptions: ['interception'],
};
const clean = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
const lookup = new Map(
  keys.flatMap((key) =>
    [metrics[key], ...(aliases[key] ?? [])].map((label) => [clean(label), key] as const),
  ),
);

export const validNumber = (key: Key | 'score', n: number) =>
  Number.isFinite(n) &&
  n >= 0 &&
  n <= (key === 'possession' ? 100 : key === 'score' ? 99 : 9999) &&
  (key === 'rating' || Number.isInteger(n));

function readRow(line: string) {
  // Tolerate common OCR confusions in otherwise recognizable numeric cells.
  const tokens = line
    .replace(/[|%:()[\]]/g, ' ')
    .trim()
    .split(/\s+/);
  const words: string[] = [];
  const cells: Value[] = [];
  let startsWithNumber = false;
  for (const token of tokens) {
    const fixed = token
      .replace(/^T(?=\d+$)/, '7')
      .replace(/[oO]/g, '0')
      .replace(/[Il]/g, '1')
      .replace(',', '.');
    if (/^\d{1,4}(?:\.\d+)?$/.test(fixed) || /^[-—–]+$/.test(fixed)) {
      if (!words.length) startsWithNumber = true;
      cells.push(Number.isFinite(+fixed) ? +fixed : null);
    } else words.push(token);
  }
  const key = lookup.get(clean(words.join(' ')));
  if (!key || !cells.length || cells.length > 6) return null;
  return {
    key,
    startsWithNumber,
    cells: cells.map((n) => (n !== null && validNumber(key, n) ? n : null)),
  };
}

const coopLabel = /\bco[\s-]?op(?:erative)?\b|\b[23]\s*v(?:s)?\s*[23]\b/i;
const soloLabel = /\b1\s*v(?:s)?\s*1\b/i;
// A central game emblem separates the two score tiles on the League screen.
// Use the spaced score format only on a recognized summary with two team names.
const leagueScore = /^(.+?[a-z.])\s+(\d{1,2})\s+(\d{1,2})\s+([a-z].*)$/i;
const scorePattern = /(?:^|\s)(\d{1,2})\s*[-–—:]\s*(\d{1,2})(?=\s|$)/;
const headerPattern =
  /^(?:match (?:facts|stats|statistics|details|result)|full time|final score|result|stats|score|details|players?|team|user names?)\b\s*[:|]?\s*/i;

export function parseReport(text: string): Report | null {
  const lines = text
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const rows = lines.map(readRow);
  const first = rows.findIndex(Boolean);
  if (first < 0) return null;
  const header = lines.slice(0, first);
  const stats: Report['stats'] = {};
  const hints = header.join(' ');
  // Prefer the recurring column count over a single spurious OCR digit.
  const counts = new Map<number, number>();
  for (const row of rows) {
    if (row) counts.set(row.cells.length, (counts.get(row.cells.length) ?? 0) + 1);
  }
  const width = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)! || b - a)[0];
  const paired = rows.some((r) => r?.startsWithNumber && r.cells.length === 2);
  const explicitSolo = soloLabel.test(hints) && width === 2 && !coopLabel.test(hints);
  const playerDetails =
    width > 2 ||
    /\b(?:players|user names|player stats|individual)\b/i.test(hints) ||
    (coopLabel.test(hints) && /\b(?:details|performance)\b/i.test(hints) && !paired) ||
    rows.some((r) => r?.key === 'assists' || r?.key === 'teamwork');
  const coop = !explicitSolo && (coopLabel.test(hints) || playerDetails);
  if (width === 1 && !coop) return null;
  // A two-sided summary alone can also be from a co-op game. Allow corrections.
  const teamSummary = paired || /\bmatch (?:stats|statistics|facts)\b/i.test(hints);
  const mode = coop ? 'Co-op' : explicitSolo || (teamSummary && width === 2) ? '1v1' : null;
  const scope = coop && (playerDetails || width === 1) ? 'players' : 'teams';
  const size = scope === 'teams' ? 2 : width;
  for (const row of rows) {
    if (!row || stats[row.key] || !row.cells.some((n) => n !== null)) continue;
    // An unreadable cell can shift every subsequent player's stats. Omit ambiguous rows.
    if (row.cells.length !== size) continue;
    stats[row.key] = row.cells;
  }
  if (Object.keys(stats).length < 2) return null;

  let names = Array.from({ length: size }, (_, i) =>
    scope === 'players' ? 'Player ' + (i + 1) : ['Left side', 'Right side'][i],
  );
  let score: Value[] = [null, null];
  for (const raw of header) {
    const line = raw
      .replace(coopLabel, '')
      .replace(soloLabel, '')
      .trim()
      .replace(headerPattern, '');
    const tiles = scope === 'teams' && stats.possession && stats.shots && line.match(leagueScore);
    if (tiles) {
      names = [tiles[1], tiles[4]].map((n) => n.replace(/([a-z])FC$/, '$1 FC'));
      score = [+tiles[2], +tiles[3]];
      continue;
    }
    const match = line.match(scorePattern);
    if (match) {
      score = [+match[1], +match[2]];
      if (scope === 'teams') {
        const sides = line.split(match[0]).map((s) => s.trim());
        if (sides.length === 2 && sides.every((s) => /[a-z]/i.test(s))) names = sides;
      }
    } else if (
      line &&
      !/^(?:stats|details|performance|match|evaluation|team stats|summary)$/i.test(line)
    ) {
      let parts = line.split(/\s*\|\s*|\s{2,}/);
      if (parts.length !== size) parts = line.split(/\s+/);
      if (parts.length === size && parts.every((p) => /^[\w@.-]+$/.test(p) && /[a-z]/i.test(p)))
        names = parts;
    }
  }
  if (scope === 'teams' && score[0] === null && stats.goals) score = [...stats.goals];
  return { mode, scope, names, score, stats };
}

export function available(report: Report) {
  return keys.filter((k) => report.stats[k]?.some((n) => n !== null));
}

export const examples = [
  `1v1 Match Stats
Atlas 4 - 2 Rovers
58 Possession 42
14 Shots 8
9 Shots on Target 4
162 Passes 118
143 Successful Passes 92
12 Interceptions 18
6 Tackles 9
2 Saves 5
5 Corner Kicks 2
3 Fouls 4
1 Offsides 0`,
  `Co-op Details
Score 3 - 1
Players Neo Kavi Avi
Goals 2 1 0
Assists 0 2 1
Shots 7 4 1
Shots on Target 4 3 1
Passes 32 67 43
Successful Passes 24 60 38
Interceptions 4 8 13
Tackles 2 4 8
Dribbles 12 6 3
Fouls 0 2 1`,
].map((text) => parseReport(text)!);

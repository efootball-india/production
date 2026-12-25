export type Attributes = Record<string, number>;
export type Build = {
  captured: string;
  overall: number;
  stats: Attributes;
  points: number;
  allocation: Attributes;
  boosters: string;
};
export type Profile = {
  playerType: number;
  overallRating: number;
  position: string;
  additionalPositions?: {position: string; familiarity: number}[];
  countryId?: number;
  country?: string;
  team?: string;
  league?: string;
  playingStyle: string;
  playingStyleDefensive?: string;
  age: number;
  height: number;
  weight: number;
  preferredFoot: string;
  weakFootUsage: string | number;
  weakFootAccuracy: string | number;
  injuryResistance: string | number;
  form: string | number;
  condition: string | number;
  levelCap?: number;
  skills: string[];
  comSkills: string[];
  stats: Attributes;
  playerModel?: Attributes;
};
export type Edition = {
  id: string;
  captured: string | null;
  profile: Profile | null;
  build: Build | null;
};

const types: Record<number, string> = {
  2: 'Featured', 3: 'Trending', 4: 'Legend', 5: 'Epic', 6: 'Highlight', 7: 'Big Time', 8: 'Show Time',
};

export function typeName(code: number) {
  return types[code] ?? 'Special';
}

export function displayLabel(key: string) {
  return key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^gk\b/i, 'GK').replace(/^./, c => c.toUpperCase());
}

export function translate(profile: Profile, labels: Map<string, string>): Profile {
  const skill = (key: string) => labels.get(key) || displayLabel(key);
  function value(code: number | string, options: string[]) {
    return typeof code === 'string' ? code : options[code] ?? '—';
  }
  return {
    ...profile,
    country: labels.get('country.' + profile.countryId),
    skills: profile.skills.map(skill),
    comSkills: profile.comSkills.map(skill),
    weakFootUsage: value(profile.weakFootUsage, ['Almost never', 'Rarely', 'Occasionally', 'Regularly']),
    weakFootAccuracy: value(profile.weakFootAccuracy, ['Low', 'Medium', 'High', 'Very high']),
    injuryResistance: value(profile.injuryResistance, ['Low', 'Medium', 'High']),
    form: value(profile.form, ['Inconsistent', 'Standard', 'Unwavering']),
    condition: value(profile.condition, ['E', 'D', 'C', 'B', 'A']),
  };
}

export function orderEditions(a: Edition, b: Edition) {
  return (b.profile?.overallRating ?? 0) - (a.profile?.overallRating ?? 0) ||
    (b.captured || '').localeCompare(a.captured || '') || a.id.localeCompare(b.id);
}

export const sections = [
  ['Attack', ['offensiveAwareness', 'finishing', 'heading', 'setPieceTaking', 'curl']],
  ['Control & passing', ['ballControl', 'dribbling', 'tightPossession', 'lowPass', 'loftedPass']],
  ['Physical', ['speed', 'acceleration', 'kickingPower', 'jump', 'physicalContact', 'balance', 'stamina']],
  ['Defence', ['defensiveAwareness', 'ballWinning', 'aggression', 'defensiveEngagement']],
  ['Goalkeeping', ['gkAwareness', 'gkCatching', 'gkClearing', 'gkReflexes', 'gkReach']],
] as const;

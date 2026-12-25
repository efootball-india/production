export type NameGroup = { name: string; count: number; cover: string };

// Fold the query and display name alike, without changing the original spelling.
export function foldName(name: string) {
  return name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/ß/g, 'ss')
    .replace(/[’'`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function indexNames(names: NameGroup[]) {
  return names.map(group => ({ ...group, key: foldName(group.name) }));
}

export function searchNames(
  index: ReturnType<typeof indexNames>, query: string, letter: string, alphabetical: boolean,
) {
  const key = foldName(query);
  const words = key.split(' ');
  const matches = index.filter(entry =>
    (!letter || entry.key.startsWith(letter.toLowerCase())) &&
    (!query.trim() || (key && words.every(word => entry.key.includes(word))))
  );
  return matches.sort((a, b) =>
    Number(b.key === key) - Number(a.key === key) ||
    (alphabetical ? 0 : b.count - a.count) ||
    a.key.localeCompare(b.key, 'en') || a.name.localeCompare(b.name, 'en')
  );
}

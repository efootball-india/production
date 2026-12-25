import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import index from '../../../data/names.json';
import type { Edition } from './profiles';

const byName = new Map(index.map(row => [row.name, row]));
let snapshot: Buffer | undefined;

export function readCatalogue() {
  return index.map(({ name, count, cover }) => ({ name, count, cover }));
}

// File locations come only from the generated index, never from the query string.
export function readEditions(name: string): Edition[] {
  const row = byName.get(name);
  if (!row) return [];
  snapshot ??= readFileSync(join(process.cwd(), 'data', 'editions.bin'));
  const block = snapshot.subarray(row.offset, row.offset + row.length);
  return JSON.parse(gunzipSync(block).toString('utf8'));
}

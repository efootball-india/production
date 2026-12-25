// Build the read-only server snapshot with Node 24. The source database stays local.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { orderEditions, sections, translate } from '../src/lib/catalogue/profiles.ts';

const db = new DatabaseSync('data/card-names.sqlite', {readOnly: true});
const labels = new Map(db.prepare('SELECT key,value FROM reference').all().map(r => [r.key,r.value]));
const fields = [
  'playerType','position','overallRating','team','league','country','playingStyle',
  'playingStyleDefensive','age','height','weight','preferredFoot','weakFootUsage',
  'weakFootAccuracy','form','condition','injuryResistance','levelCap','skills',
  'comSkills','stats','additionalPositions','playerModel',
];
const stats = sections.flatMap(([, keys]) => keys);
const groups = new Map();
for (const row of db.prepare(`
  SELECT c.name, c.id, p.captured, p.payload, b.payload AS build
  FROM cards c LEFT JOIN profile_cache p USING(id) LEFT JOIN builds b USING(id)
  ORDER BY c.name, c.id
`).iterate()) {
  assert.match(row.id, /^[1-9][0-9]{0,19}$/);
  const source = JSON.parse(row.payload);
  assert.equal(source?.id, row.id, 'Missing or mismatched card profile');
  const translated = translate(source, labels);
  const profile = Object.fromEntries(fields.map(key => [key, translated[key]]));
  const build = JSON.parse(row.build);
  assert(stats.every(k => Number.isFinite(profile.stats[k]) && (!build || Number.isFinite(build.stats[k]))));
  if (!groups.has(row.name)) groups.set(row.name, []);
  groups.get(row.name).push({id:row.id, captured:row.captured, profile, build});
}
db.close();
assert(groups.size);
const index = [];
const parts = [];
let offset = 0;
for (const [name, editions] of groups) {
  editions.sort(orderEditions);
  const block = gzipSync(JSON.stringify(editions));
  index.push({name, cover:editions[0].id, count:editions.length, offset, length:block.length});
  offset += block.length;
  parts.push(block);
}
writeFileSync('data/editions.bin', Buffer.concat(parts));
writeFileSync('data/names.json', JSON.stringify(index) + '\n');
console.log(index.length, 'names,', index.reduce((n, row) => n + row.count, 0), 'editions');

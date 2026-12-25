import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexNames, searchNames } from '../src/lib/catalogue/search.ts';

const index = indexNames([
  { name: 'Ethan Mbappe', count: 1 },
  { name: 'Kylian Mbappé', count: 2 },
  { name: 'Martin Ødegaard', count: 1 },
  { name: 'Alexander-Arnold', count: 1 },
  { name: 'N’Golo Kanté', count: 1 },
  { name: 'Dani', count: 1 },
  { name: 'Daniel', count: 2 },
]);
const names = (q, letter = '', alphabetical = false) =>
  searchNames(index, q, letter, alphabetical).map(row => row.name);

test('ignores accents, case, apostrophes, hyphens, whitespace and word order', () => {
  assert.deepEqual(names('  MBAPPÉ '), ['Kylian Mbappé', 'Ethan Mbappe']);
  assert.deepEqual(names('odegaard'), ['Martin Ødegaard']);
  assert.deepEqual(names('arnold alex'), ['Alexander-Arnold']);
  assert.deepEqual(names("Kante n'golo"), ['N’Golo Kanté']);
  assert.deepEqual(names('ngolo'), ['N’Golo Kanté']);
});

test('filters by initial and ranks exact names ahead of longer matches', () => {
  assert.deepEqual(names('', 'E'), ['Ethan Mbappe']);
  assert.deepEqual(names('Dani'), ['Dani', 'Daniel']);
  assert.deepEqual(names('mbapp', '', true), ['Ethan Mbappe', 'Kylian Mbappé']);
  assert.deepEqual(names('no-such-player'), []);
  assert.deepEqual(names('???'), []);
  assert.equal(names('   ').length, index.length);
});

import { orderEditions, sections, translate, typeName } from '../src/lib/catalogue/profiles.ts';

test('selects highest rated available edition ahead of missing ones without conflating IDs', () => {
  const rows = [
    { id: '1', profile: null },
    { id: '2', profile: { overallRating: 90 }, captured: '2026-10-18' },
    { id: '3', profile: { overallRating: 90 }, captured: '2026-12-25' },
    { id: '4', profile: { overallRating: 99 }, captured: '2026-10-18' },
  ];
  assert.deepEqual(rows.sort(orderEditions).map(r => r.id), ['4', '3', '2', '1']);
});

test('translates source labels and preserves zero values and already named traits', () => {
  const p = translate({
    skills: ['hellTrick'], comSkills: ['earlyCross'], countryId: 5, weakFootUsage: 0,
    weakFootAccuracy: 3, form: 'Standard', condition: 0, injuryResistance: 0,
  }, new Map([['country.5', 'Testland'], ['hellTrick', 'Heel Trick']]));
  assert.equal(p.country, 'Testland');
  assert.deepEqual(p.skills, ['Heel Trick']);
  assert.deepEqual(p.comSkills, ['Early Cross']);
  assert.equal(p.condition, 'E');
  assert.equal(p.form, 'Standard');
  assert.equal(p.weakFootAccuracy, 'Very high');
  assert.equal(p.weakFootUsage, 'Almost never');
  assert.equal(p.injuryResistance, 'Low');
  assert.equal(typeName(5), 'Epic');
  assert.equal(new Set(sections.flatMap(([,fields]) => fields)).size, 26);
});

test('release snapshot covers each edition once with matching cover and complete attributes', async () => {
  const {readFileSync} = await import('node:fs');
  const {gunzipSync} = await import('node:zlib');
  const bytes = readFileSync('data/editions.bin');
  const index = JSON.parse(readFileSync('data/names.json', 'utf8'));
  const seen = new Set();
  let cursor = 0;
  assert(index.length > 0);
  assert.equal(new Set(index.map(row => row.name)).size, index.length);
  for (const row of index) {
    assert.equal(row.offset, cursor);
    cursor += row.length;
    const cards = JSON.parse(gunzipSync(bytes.subarray(row.offset, cursor)));
    assert.equal(cards.length, row.count);
    assert.equal(cards[0].id, row.cover);
    for (const card of cards) {
      assert.match(card.id, /^[0-9]+$/);
      assert(!seen.has(card.id));
      seen.add(card.id);
      assert.equal(Object.keys(card.profile.stats).length, 26);
      assert(!('imageUrl' in card.profile));
      for (const [, keys] of sections) {
        for (const key of keys) {
          assert(Number.isFinite(card.profile.stats[key]));
          if (card.build) assert(Number.isFinite(card.build.stats[key]));
        }
      }
    }
  }
  assert.equal(cursor, bytes.length);
});

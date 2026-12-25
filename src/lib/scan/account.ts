import type { SupabaseClient } from '@supabase/supabase-js';
import type { Scan } from '../insights/history';
import type { Key, Report } from './report';

export type Saved = Scan & { revision?: number };

type Row = {
  player_id: string;
  scanned_at: number;
  report: Report;
  played_on: string | null;
  self_index: number | null;
  minutes: number | null;
  revision: number;
};

const fields = 'player_id,scanned_at,report,played_on,self_index,minutes,revision';
const pageSize = 200;
export class ScanConflict extends Error {}

// Project onto the stored schema. A photo, OCR text, or stray local property must
// never be included in a write. Stable metric order also survives jsonb reordering.
export function cleanScan(scan: Saved): Saved {
  const { at, data, self, minutes, playedOn } = scan;
  const { names, score, scope, mode, stats } = data;
  if (
    !Number.isSafeInteger(at) ||
    at < 1 ||
    at > 8640000000000000 ||
    (mode !== '1v1' && mode !== 'Co-op') ||
    (scope !== 'teams' && scope !== 'players') ||
    !Array.isArray(names) ||
    names.length < 1 ||
    names.length > 6 ||
    (scope === 'teams' && names.length !== 2) ||
    (mode === '1v1' && scope !== 'teams') ||
    names.some((n) => typeof n !== 'string' || !n.trim() || n.length > 256) ||
    !Array.isArray(score) ||
    score.length !== 2 ||
    !score.every((n) => n === null || (Number.isInteger(n) && n >= 0 && n <= 99)) ||
    !stats ||
    typeof stats !== 'object' ||
    Array.isArray(stats) ||
    (self != null && (!Number.isInteger(self) || self < 0 || self >= names.length)) ||
    (minutes != null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 120)) ||
    (playedOn != null &&
      (typeof playedOn !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(playedOn) ||
        new Date(playedOn).toISOString().slice(0, 10) !== playedOn))
  )
    throw new Error('Invalid scan');
  const rows: Report['stats'] = {};
  for (const k of Object.keys(stats).sort() as Key[]) {
    const values = stats[k];
    if (
      !/^[a-z][a-zA-Z]{0,31}$/.test(k) ||
      !Array.isArray(values) ||
      values.length !== names.length ||
      !values.every((n) => n === null || (Number.isFinite(n) && n >= 0 && n <= 9999))
    )
      throw new Error('Invalid stats');
    rows[k] = values;
  }
  return { at, data: { mode, scope, names, score, stats: rows }, playedOn, self, minutes };
}

function decode(row: Row, playerId: string): Saved {
  if (row.player_id !== playerId || !Number.isInteger(row.revision))
    throw new Error('Unexpected scan');
  return {
    ...cleanScan({
      at: row.scanned_at,
      data: row.report,
      self: row.self_index ?? undefined,
      minutes: row.minutes ?? undefined,
      playedOn: row.played_on ?? undefined,
    }),
    revision: row.revision,
  };
}

const details = (scan: Scan) => ({
  played_on: scan.playedOn ?? null,
  self_index: scan.self ?? null,
  minutes: scan.minutes ?? null,
});

export function accountScans(client: SupabaseClient, playerId: string, testing = false) {
  const table = testing ? 'player_sample_scans' : 'player_match_scans';
  const owned = () => client.from(table).select(fields).eq('player_id', playerId);
  async function list() {
    const result: Saved[] = [];
    // Keyset pagination avoids offsets shifting when another device adds a match.
    for (;;) {
      const query = owned().order('scanned_at', { ascending: false }).limit(pageSize);
      if (result.length) query.lt('scanned_at', result[result.length - 1].at);
      const { data, error } = await query;
      if (error) throw error;
      for (const row of data) result.push(decode(row, playerId));
      if (data.length < pageSize) return result;
    }
  }

  async function add(scans: Scan[]) {
    const items = scans.map(cleanScan);
    const result: Saved[] = [];
    for (let i = 0; i < items.length; i += 50) {
      const batch = items.slice(i, i + 50);
      const { error } = await client.from(table).upsert(
        batch.map((scan) => ({
          player_id: playerId,
          scanned_at: scan.at,
          report: scan.data,
          ...details(scan),
        })),
        { onConflict: 'player_id,scanned_at', ignoreDuplicates: true },
      );
      if (error) throw error;
      // Confirm every write, including retries after a lost response. Never replace
      // a conflicting report or overwrite newer edits with an old browser copy.
      const read = await owned().in(
        'scanned_at',
        batch.map((x) => x.at),
      );
      if (read.error) throw read.error;
      const confirmed = new Map(read.data.map((row) => [row.scanned_at, decode(row, playerId)]));
      for (const scan of batch) {
        const saved = confirmed.get(scan.at);
        if (!saved || JSON.stringify(saved.data) !== JSON.stringify(scan.data))
          throw new ScanConflict();
        result.push(saved);
      }
    }
    return result;
  }

  async function change(scan: Saved, remove: boolean) {
    if (!scan.revision) throw new ScanConflict();
    const request = remove
      ? client.from(table).delete()
      : client.from(table).update({ ...details(cleanScan(scan)), revision: scan.revision + 1 });
    const { data, error } = await request
      .eq('player_id', playerId)
      .eq('scanned_at', scan.at)
      .eq('revision', scan.revision)
      .select(fields);
    if (error) throw error;
    if (data.length !== 1) throw new ScanConflict();
    return decode(data[0], playerId);
  }
  async function clearSamples(ids: number[]) {
    if (!testing) throw new Error('Only test records can be cleared');
    const { error } = await client
      .from('player_sample_scans')
      .delete()
      .eq('player_id', playerId)
      .in('scanned_at', ids);
    if (error) throw error;
  }
  return { list, add, change, clearSamples };
}

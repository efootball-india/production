import type { Report } from '../scan/report';
import type { Entry } from './engine';

// Existing saves have neither the played date nor a confirmed player column.
export type Scan = { at: number; data: Report; self?: number; playedOn?: string; minutes?: number };

export function localDay(at = Date.now()) {
  const date = new Date(at);
  return new Date(at - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function personal(data: Report) {
  return (
    (data.mode === '1v1' && data.scope === 'teams' && data.names.length === 2) ||
    (data.mode === 'Co-op' && data.scope === 'players')
  );
}

export function attributed(scan: Scan): scan is Entry & Pick<Scan, 'minutes'> {
  return (
    personal(scan.data) &&
    typeof scan.playedOn === 'string' &&
    !!scan.playedOn &&
    typeof scan.self === 'number' &&
    Number.isInteger(scan.self) &&
    scan.self >= 0 &&
    scan.self < scan.data.names.length
  );
}

export function sameMatch(a: Scan, b: Scan) {
  if (
    !a.playedOn ||
    a.playedOn !== b.playedOn ||
    a.data.mode !== b.data.mode ||
    a.data.scope !== b.data.scope
  )
    return false;
  function fingerprint({ data }: Scan) {
    const keys = Object.keys(data.stats).sort() as (keyof Report['stats'])[];
    // Ignore the order of the columns. Retain each player's stats and score.
    const columns = data.names
      .map((name, i) =>
        JSON.stringify([
          name.trim().toLowerCase(),
          data.scope === 'teams' ? data.score[i] : null,
          ...keys.map((k) => data.stats[k]?.[i]),
        ]),
      )
      .sort();
    return JSON.stringify([keys, columns, data.scope === 'players' ? data.score : null]);
  }
  return fingerprint(a) === fingerprint(b);
}

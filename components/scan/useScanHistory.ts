'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { accountScans, cleanScan, ScanConflict, type Saved } from '@/lib/scan/account';

type Task = 'save' | 'edit' | 'delete' | 'import' | 'seed' | 'clear';

export function useScanHistory(playerId?: string, testing = false) {
  const key = 'eftbl:scans:v1:' + (playerId ?? 'local');
  const store = useMemo(
    () => (playerId ? accountScans(createClient(), playerId, testing) : null),
    [playerId, testing],
  );
  const [history, setHistory] = useState<Saved[]>([]);
  const [legacy, setLegacy] = useState<Saved[]>([]);
  const [legacyNotice, setLegacyNotice] = useState('');
  const [active, setActive] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [writing, setWriting] = useState<Task>();
  const [problem, setProblem] = useState('');
  const [conflict, setConflict] = useState(false);
  const request = useRef(0);
  const busy = useRef(false);
  const localSnapshot = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    const op = ++request.current;
    setLoading(true);
    try {
      let local: Saved[] = [];
      try {
        localSnapshot.current = testing ? null : localStorage.getItem(key);
        local = JSON.parse(localSnapshot.current ?? '[]').map(cleanScan);
        setLegacyNotice('');
      } catch {
        if (!store) throw new Error('Cannot read browser history');
        setLegacyNotice('Older browser saves could not be read. Account sync is still available.');
      }
      if (store) setLegacy(local);
      const rows = store ? await store.list() : local;
      if (op !== request.current) return;
      setHistory(rows);
      setReady(true);
      setActive((id) => (rows.some((s) => s.at === id) ? id : (rows[0]?.at ?? null)));
      setProblem('');
      setConflict(false);
    } catch {
      if (op === request.current)
        setProblem(
          store
            ? 'Couldn’t load account scans. Check your connection and sign-in, then refresh.'
            : 'Saved scans are unavailable in this browser.',
        );
    } finally {
      if (op === request.current) setLoading(false);
    }
  }, [store, key, testing]);

  useEffect(() => {
    void refresh();
    return () => {
      request.current++;
    };
  }, [refresh]);

  async function write(task: Task, scan?: Saved) {
    if (busy.current || loading || !ready) return false;
    busy.current = true;
    ++request.current;
    setWriting(task);
    setProblem('');
    try {
      let updates: Saved[] = [];
      if (task === 'seed' || task === 'clear') {
        if (!testing || !store) throw new Error('Test history required');
        const { fixtures } = await import('@/lib/scan/fixtures');
        if (task === 'seed') await store.add(fixtures);
        else await store.clearSamples(fixtures.map((f) => f.at));
        const rows = await store.list();
        setHistory(rows);
        setActive(rows[0]?.at ?? null);
        return true;
      }
      if (task === 'import' && store && !testing) {
        updates = await store.add(legacy);
        // Only retire the exact browser copy we read, after all reports were verified.
        if (localStorage.getItem(key) === localSnapshot.current) {
          localStorage.removeItem(key);
          setLegacy([]);
          setLegacyNotice('Browser scans imported to your account.');
        } else {
          setLegacyNotice('Browser scans changed during import. Refresh to check for more.');
        }
      } else if (scan) {
        if (!store) updates = [scan];
        else if (task === 'save') updates = await store.add([scan]);
        else updates = [await store.change(scan, task === 'delete')];
      }
      const ids = new Set(updates.map((s) => s.at));
      const next = [
        ...(task === 'delete' ? [] : updates),
        ...history.filter((s) => !ids.has(s.at)),
      ].sort((a, b) => b.at - a.at);
      if (!store) localStorage.setItem(key, JSON.stringify(next));
      setHistory(next);
      setActive(task === 'delete' || task === 'import' ? (next[0]?.at ?? null) : scan!.at);
      return true;
    } catch (error) {
      if (error instanceof ScanConflict) {
        setConflict(true);
        setProblem(
          'This report changed on another device. Refresh your account scans before continuing.',
        );
      } else if (task === 'import') {
        setProblem('Import incomplete. Your browser copy remains available. Try importing again.');
      } else {
        setProblem(
          store
            ? 'Couldn’t confirm the change. Check your connection and try again.'
            : 'This browser couldn’t save the change. Check device storage.',
        );
      }
      return false;
    } finally {
      busy.current = false;
      setWriting(undefined);
    }
  }
  return {
    history,
    active,
    setActive,
    ready,
    loading,
    writing,
    refresh,
    write,
    problem,
    conflict,
    legacyCount: legacy.length,
    legacyNotice,
  };
}

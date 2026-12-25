'use client';

import { useEffect, useRef, useState } from 'react';
import { available, examples, type Report } from '@/lib/scan/report';
import { Analysis, EditReport } from './Analysis';
import Capture, { CameraIcon } from './Capture';
import { attributed, localDay, personal, sameMatch } from '@/lib/insights/history';
import type { Saved } from '@/lib/scan/account';
import { useScanHistory } from './useScanHistory';
import { fixtures } from '@/lib/scan/fixtures';
import Insights from '../insights/Insights';
import s from './scan.module.css';

function Attribution({ scan, update }: { scan: Saved; update: (r: Saved) => void }) {
  return (
    <div className={s.attribution}>
      {personal(scan.data) ? (
        <label>
          My column
          <select
            value={scan.self ?? ''}
            onChange={(e) =>
              update({ ...scan, self: e.target.value === '' ? undefined : +e.target.value })
            }
          >
            <option value="">Skip insights</option>
            {scan.data.names.map((name, i) => (
              <option key={i} value={i}>
                {i + 1} · {name}
              </option>
            ))}
          </select>
        </label>
      ) : scan.data.mode ? (
        <span>Personal co-op insights need a screen with individual player stats.</span>
      ) : (
        <span>Choose a mode to identify your column.</span>
      )}
      <label>
        Played on
        <input
          type="date"
          value={scan.playedOn ?? ''}
          max={localDay()}
          onChange={(e) => update({ ...scan, playedOn: e.target.value })}
        />
      </label>
      <label>
        Match length (min)
        <input
          type="number"
          inputMode="numeric"
          placeholder="Optional"
          min={1}
          max={120}
          value={scan.minutes ?? ''}
          onChange={(e) =>
            update({ ...scan, minutes: e.target.value === '' ? undefined : e.target.valueAsNumber })
          }
        />
      </label>
    </div>
  );
}

function Shirt() {
  return (
    <svg viewBox="0 0 56 56" width="60" height="60" aria-hidden="true">
      <path fill="currentColor" d="M18 5q10 10 20 0l9 4 8 13-10 6-4-6v28H15V22l-4 6-10-6L9 9z" />
      <path
        d="M19 6q9 14 18 0M3 21l9 5m32 0 9-5M16 47h24"
        stroke="hsl(var(--bg))"
        fill="none"
        strokeWidth="1.7"
      />
      <text x="28" y="37" textAnchor="middle" fontSize="19" fontWeight="900" fill="hsl(var(--bg))">
        10
      </text>
    </svg>
  );
}

export default function MatchScanner({
  playerId,
  initialInsights = false,
  testing = false,
}: {
  playerId?: string;
  initialInsights?: boolean;
  testing?: boolean;
}) {
  const preview = !playerId;
  const {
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
    legacyCount,
    legacyNotice,
  } = useScanHistory(playerId, testing);
  const [confirmClear, setConfirmClear] = useState(false);
  const sampleCount = testing
    ? fixtures.filter((f) => history.some((row) => row.at === f.at)).length
    : 0;
  const busy = loading || !!writing;
  const draftTime = useRef(0);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Report | null>(null);
  const [photo, setPhoto] = useState('');
  const [editing, setEditing] = useState(false);
  const [sample, setSample] = useState(0);
  const [notice, setNotice] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [insights, viewInsights] = useState(initialInsights);
  const [metadata, setMetadata] = useState<Pick<Saved, 'self' | 'playedOn' | 'minutes'>>({});
  const [revising, revise] = useState<Saved | null>(null);
  const [duplicate, setDuplicate] = useState<string>();
  const panel = useRef<HTMLElement>(null);
  const saved = history.find((row) => row.at === active);
  const data = draft ?? saved?.data ?? examples[sample];
  const demo = !draft && !saved;
  function changeView(showInsights: boolean) {
    viewInsights(showInsights);
    revise(null);
    setNotice('');
    setDeleting(false);
    setDuplicate(undefined);
    const url = new URL(window.location.href);
    if (showInsights) url.searchParams.set('view', 'insights');
    else url.searchParams.delete('view');
    window.history.replaceState(window.history.state, '', url);
  }

  useEffect(() => {
    if (preview || draft || open || revising || deleting || conflict) return;
    function visible() {
      if (document.visibilityState === 'visible') {
        setNotice('');
        void refresh();
      }
    }
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', visible);
    return () => {
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', visible);
    };
  }, [preview, draft, open, revising, deleting, conflict, refresh]);
  function clearDraft() {
    revise(null);
    setMetadata({});
    setDuplicate(undefined);
    setPhoto('');
    setDraft(null);
    setEditing(false);
    setDeleting(false);
    setNotice('');
  }
  function acceptable(row: Saved) {
    if (
      row.minutes !== undefined &&
      (!Number.isInteger(row.minutes) || row.minutes < 1 || row.minutes > 120)
    ) {
      setNotice('Use the scheduled match length in whole minutes, or leave it blank.');
      return false;
    }
    if (!row.playedOn || row.playedOn > localDay() || !/^\d{4}-\d{2}-\d{2}$/.test(row.playedOn)) {
      setNotice('Check the match date. It must be today or earlier.');
      return false;
    }
    const signature = JSON.stringify([row.data, row.playedOn, row.self]);
    if (
      duplicate !== signature &&
      history.some((other) => row.at !== other.at && sameMatch(row, other))
    ) {
      setDuplicate(signature);
      setNotice(
        'This looks like a match already saved on this date. Save again only if this was a separate game.',
      );
      return false;
    }
    return true;
  }
  async function save() {
    if (
      !draft ||
      !draft.mode ||
      draft.names.some((n) => !n.trim()) ||
      available(draft).length < 2
    ) {
      setNotice('Check the mode, names and at least two stat rows.');
      return;
    }
    const at = draftTime.current;
    const next = {
      at,
      data: draft,
      ...metadata,
      self: personal(draft) ? metadata.self : undefined,
    };
    if (acceptable(next) && (await write('save', next))) {
      clearDraft();
      const location = testing ? 'to test history' : preview ? 'on this device' : 'to your account';
      setNotice(
        'Saved ' +
          location +
          (attributed(next) ? ' and added to your insights.' : ' without personal insights.') +
          ' Photo discarded.',
      );
    }
  }

  return (
    <section className={s.scanner} aria-label="Match scanner">
      <div className={s.heading}>
        {preview ? (
          <div className={s.title}>
            <Shirt />
            <div>
              <small>Local preview</small>
              <h1>
                My profile<span>.</span>
              </h1>
            </div>
          </div>
        ) : (
          <h2>
            {testing ? 'Test scans' : 'Match scans'}
            <span>.</span>
          </h2>
        )}
        <button
          type="button"
          className={s.primary}
          disabled={busy || !ready || !!draft || !!revising || conflict}
          onClick={() => setOpen(true)}
        >
          <CameraIcon />
          Scan match
        </button>
      </div>
      {testing && ready && !draft && !revising && (
        <div className={s.testTools}>
          <p>
            <strong>{sampleCount} / 50 samples</strong> · Saved separately from your real matches.
            Camera tests go here too.
          </p>
          <div>
            {sampleCount < 50 && !confirmClear && (
              <button
                disabled={busy}
                onClick={async () => {
                  clearDraft();
                  if (await write('seed')) changeView(true);
                }}
              >
                {sampleCount ? 'Restore missing samples' : 'Load 50 sample matches'}
              </button>
            )}
            {sampleCount > 0 && (
              <button
                disabled={busy}
                onClick={async () => {
                  if (!confirmClear) {
                    setConfirmClear(true);
                    return;
                  }
                  if (await write('clear')) {
                    clearDraft();
                    setConfirmClear(false);
                    changeView(false);
                  }
                }}
              >
                {confirmClear ? 'Confirm removal of samples' : 'Remove samples'}
              </button>
            )}
            {confirmClear && <button onClick={() => setConfirmClear(false)}>Cancel</button>}
          </div>
        </div>
      )}
      {!preview && (
        <div className={s.sync}>
          <div>
            <span role="status">
              {writing === 'seed'
                ? 'Saving 50 sample matches…'
                : writing === 'clear'
                  ? 'Removing sample matches…'
                  : loading
                    ? 'Loading account scans…'
                    : writing === 'import'
                      ? 'Importing scans…'
                      : writing === 'delete'
                        ? 'Deleting scan…'
                        : writing
                          ? 'Saving to your account…'
                          : problem ||
                            (testing
                              ? 'Test history · Private to your account'
                              : 'Private to your account · Photos stay on this device')}
            </span>
            {!writing && ((!draft && !revising) || conflict || !ready) && (
              <button
                disabled={busy}
                onClick={() => {
                  setNotice('');
                  revise(null);
                  setDeleting(false);
                  void refresh();
                }}
              >
                Refresh scans
              </button>
            )}
          </div>
          {legacyCount > 0 && ready && !draft && !revising && (
            <div className={s.import}>
              <span>
                {legacyCount} {legacyCount === 1 ? 'scan is' : 'scans are'} saved in this browser.
                Move {legacyCount === 1 ? 'it' : 'them'} to your account for access on all devices.
              </span>
              <button disabled={busy || conflict} onClick={() => void write('import')}>
                Import scans
              </button>
            </div>
          )}
          {legacyNotice && <p role="status">{legacyNotice}</p>}
        </div>
      )}
      {!testing && !draft && !revising && (
        <a className={s.labLink} href="/scan-test">
          Try 50 simulated matches →
        </a>
      )}
      {preview && problem && <p role="alert">{problem}</p>}
      {ready && (
        <fieldset disabled={!!writing} className={s.workspace}>
          {!draft && (
            <div className={s.views}>
              <button aria-pressed={!insights} onClick={() => changeView(false)}>
                Match report
              </button>
              <button aria-pressed={insights} onClick={() => changeView(true)}>
                Insights
              </button>
            </div>
          )}
          {open && (
            <Capture
              close={() => setOpen(false)}
              done={(r, image) => {
                setOpen(false);
                changeView(false);
                setMetadata({ playedOn: localDay() });
                draftTime.current = Date.now();
                setDraft(r);
                setPhoto(image);
                setEditing(!r.mode);
                setDeleting(false);
                setNotice('');
                requestAnimationFrame(() => panel.current?.focus());
              }}
            />
          )}
          {insights ? (
            <Insights
              key={history.length}
              history={history}
              testing={testing}
              openMatch={(at) => {
                if (at !== undefined) setActive(at);
                changeView(false);
                requestAnimationFrame(() => panel.current?.focus());
              }}
            />
          ) : (
            <>
              <section ref={panel} tabIndex={-1} className={s.report} aria-label="Match analysis">
                <div className={s.bar}>
                  <span>
                    {demo
                      ? 'Example report'
                      : draft
                        ? 'Review scan'
                        : preview
                          ? 'Saved on device'
                          : testing
                            ? 'Saved to test history'
                            : 'Saved to account'}
                  </span>
                  {demo ? (
                    <div className={s.tabs}>
                      {examples.map((example, i) => (
                        <button key={i} aria-pressed={i === sample} onClick={() => setSample(i)}>
                          {example.mode}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <strong>
                      {data.mode ?? 'Check mode'} ·{' '}
                      {data.scope === 'players' ? 'Individual' : 'Team'} stats
                    </strong>
                  )}
                </div>
                {draft && (
                  <>
                    <div className={s.actions}>
                      <button onClick={clearDraft}>Discard</button>
                      <button onClick={() => setEditing(!editing)}>
                        {editing ? 'See chart' : 'Edit stats'}
                      </button>
                      <button className={s.save} disabled={busy || conflict} onClick={save}>
                        Save scan
                      </button>
                    </div>
                    <Attribution
                      scan={{ at: 0, data: draft, ...metadata }}
                      update={({ self, playedOn, minutes }) =>
                        setMetadata({ self, playedOn, minutes })
                      }
                    />
                    <p className={s.note}>
                      Check the numbers and date. Select your column to include this match in
                      personal insights.{' '}
                      {preview
                        ? 'Saved on this device.'
                        : 'Stats are saved privately to your account.'}{' '}
                      Photos are discarded after review.
                    </p>
                    <details className={s.photo}>
                      <summary>View captured photo</summary>
                      <img src={photo} alt="Captured match stats for comparison" />
                    </details>
                  </>
                )}
                {saved &&
                  !draft &&
                  (revising ? (
                    <>
                      <Attribution scan={revising} update={revise} />
                      <div className={s.actions}>
                        <button onClick={clearDraft}>Cancel</button>
                        <button
                          className={s.save}
                          disabled={busy || conflict}
                          onClick={async () => {
                            if (acceptable(revising) && (await write('edit', revising))) {
                              clearDraft();
                              setNotice('Match details updated.');
                            }
                          }}
                        >
                          Save details
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className={s.identity}>
                      <span>
                        {attributed(saved)
                          ? 'My column · ' + saved.data.names[saved.self]
                          : 'Excluded from personal insights'}
                        {saved.playedOn ? ' · ' + saved.playedOn : ''}
                        {saved.minutes ? ' · ' + saved.minutes + ' min' : ''}
                      </span>
                      <button
                        onClick={() => {
                          setNotice('');
                          setDeleting(false);
                          revise({ ...saved, playedOn: saved.playedOn ?? localDay(saved.at) });
                        }}
                      >
                        Edit match details
                      </button>
                    </div>
                  ))}
                {notice && (
                  <p role="status" className={s.note}>
                    {notice}
                  </p>
                )}
                {draft && editing ? (
                  <EditReport value={draft} change={setDraft} />
                ) : (
                  <Analysis key={demo ? 'sample' + sample : photo ? 'new' : active} data={data} />
                )}
                {saved && !draft && !revising && (
                  <div className={s.actions}>
                    {deleting && <button onClick={() => setDeleting(false)}>Cancel</button>}
                    <button
                      disabled={busy || conflict}
                      onClick={async () => {
                        if (!deleting) {
                          setDeleting(true);
                          return;
                        }
                        if (await write('delete', saved)) clearDraft();
                      }}
                    >
                      {deleting
                        ? preview
                          ? 'Confirm deletion'
                          : 'Delete from account'
                        : 'Delete scan'}
                    </button>
                  </div>
                )}
              </section>
              {demo && (
                <p className={s.caption}>
                  Sample data · Scan an English match stats or co-op details screen to see your own
                  report.
                </p>
              )}
              {history.length > 0 && !draft && (
                <div className={s.history}>
                  <h3>
                    {testing ? 'Test history' : 'My scans'} <span>/{history.length}</span>
                  </h3>
                  {history.map((row) => (
                    <button
                      key={row.at}
                      aria-pressed={active === row.at}
                      onClick={() => {
                        clearDraft();
                        setActive(row.at);
                        panel.current?.focus();
                      }}
                    >
                      <span>
                        {row.data.names.join(row.data.scope === 'teams' ? ' vs ' : ' · ')}
                      </span>
                      <small>
                        {row.data.mode} · {row.playedOn ?? new Date(row.at).toLocaleDateString()}
                      </small>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}

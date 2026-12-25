'use client';

import { useEffect, useRef, useState } from 'react';
import { drawFixture } from '@/lib/scan/board';
import { fixtures } from '@/lib/scan/fixtures';
import { leagueRows } from '@/lib/scan/league';
import { metrics, type Report } from '@/lib/scan/report';
import { Analysis } from '../../components/scan/Analysis';
import Capture, { CameraIcon } from '../../components/scan/Capture';
import Insights from '../../components/insights/Insights';
import scan from '../../components/scan/scan.module.css';
import s from './lab.module.css';

function Compare({ actual, expected }: { actual: Report; expected: Report }) {
  const lines = [
    ...leagueRows.map((k) => ({
      title: metrics[k],
      want: expected.stats[k]!,
      got: actual.stats[k],
    })),
    { title: 'Score', want: expected.score, got: actual.score },
    { title: 'Team', want: expected.names, got: actual.names },
  ];
  const misses = lines.flatMap((line) =>
    line.want.flatMap((value, side) =>
      value === line.got?.[side]
        ? []
        : [
            {
              label: line.title + ' · ' + (side === 0 ? 'left' : 'right'),
              value,
              read: line.got?.[side] ?? 'Missing',
            },
          ],
    ),
  );
  return (
    <section className={s.result} aria-live="polite">
      <h2>{30 - misses.length} of 30 values match</h2>
      <p>Compared both teams, scores and 26 stats. Nothing was saved.</p>
      {misses.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Field</th>
              <th>Expected</th>
              <th>Read</th>
            </tr>
          </thead>
          <tbody>
            {misses.map((m) => (
              <tr key={m.label}>
                <th>{m.label}</th>
                <td>{m.value}</td>
                <td>{m.read}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default function Lab({ start, insights }: { start: number; insights: boolean }) {
  const [index, select] = useState(start);
  const [mode, show] = useState<'screen' | 'report' | 'insights'>(insights ? 'insights' : 'screen');
  const [photo, open] = useState(false);
  const [read, result] = useState<Report | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [large, expand] = useState(false);
  const match = fixtures[index];
  function pick(n: number) {
    select((n + fixtures.length) % fixtures.length);
    result(null);
  }
  useEffect(() => {
    if (canvas.current) drawFixture(canvas.current, match, index + 1);
    const url = new URL(location.href);
    url.searchParams.set('match', String(index + 1));
    if (mode === 'insights') url.searchParams.set('view', 'insights');
    else url.searchParams.delete('view');
    window.history.replaceState(window.history.state, '', url);
  }, [match, index, mode]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') expand(false);
      if (
        photo ||
        mode !== 'screen' ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLInputElement
      )
        return;
      if (e.key === 'ArrowLeft') pick(index - 1);
      if (e.key === 'ArrowRight') pick(index + 1);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [index, mode, photo]);
  function download() {
    canvas.current?.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.download = 'eFTBL-test-' + String(index + 1).padStart(2, '0') + '.png';
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    });
  }
  return (
    <section className={scan.scanner}>
      <div className={s.modes}>
        <button aria-pressed={mode === 'screen'} onClick={() => show('screen')}>
          Screens
        </button>
        <button aria-pressed={mode === 'report'} onClick={() => show('report')}>
          Report
        </button>
        <button aria-pressed={mode === 'insights'} onClick={() => show('insights')}>
          50-match insights
        </button>
      </div>
      {mode === 'insights' ? (
        <Insights
          testing
          lab
          history={fixtures}
          openMatch={(at) => {
            const i = fixtures.findIndex((f) => f.at === at);
            if (i >= 0) pick(i);
            show('report');
            window.scrollTo(0, 0);
          }}
        />
      ) : (
        <>
          <div className={s.controls}>
            <button onClick={() => pick(index - 1)} aria-label="Previous match">
              ←
            </button>
            <select aria-label="Match" value={index} onChange={(e) => pick(Number(e.target.value))}>
              {fixtures.map(({ data }, i) => (
                <option key={i} value={i}>
                  {String(i + 1).padStart(2, '0')} · {data.names.join(' vs ')}
                </option>
              ))}
            </select>
            <button onClick={() => pick(index + 1)} aria-label="Next match">
              →
            </button>
            {mode === 'screen' && (
              <div className={s.tools}>
                <button onClick={download}>Save PNG</button>
                <button onClick={() => expand(true)}>Enlarge ↗</button>
              </div>
            )}
          </div>
          {mode === 'screen' ? (
            <>
              <div className={large ? s.large : s.board}>
                <canvas
                  ref={canvas}
                  width="1600"
                  height="800"
                  aria-label={
                    'Test match ' +
                    (index + 1) +
                    ' · ' +
                    match.data.names.join(' versus ') +
                    ', ' +
                    match.data.score.join(' to ') +
                    '. View the report for stats.'
                  }
                />
                {large && (
                  <div className={s.zoom}>
                    <button onClick={() => pick(index - 1)}>← Previous</button>
                    <button onClick={() => expand(false)}>Close ✕</button>
                    <button onClick={() => pick(index + 1)}>Next →</button>
                  </div>
                )}
              </div>
              <div className={s.action}>
                <p>
                  Show this screen on a monitor. On your phone, open{' '}
                  <strong>eftbl.in/scan-test</strong>, select match {index + 1} and compare a photo.
                  The test runs on your device.
                </p>
                <button className={scan.primary} onClick={() => open(true)}>
                  <CameraIcon /> Compare photo
                </button>
              </div>
              {photo && (
                <Capture
                  close={() => open(false)}
                  done={(d) => {
                    result(d);
                    open(false);
                  }}
                />
              )}
              {read && <Compare expected={match.data} actual={read} />}
            </>
          ) : (
            <section className={scan.report}>
              <div className={scan.bar}>
                <span>Simulated · {match.playedOn}</span>
                <strong>Atlas FC · {match.self ? 'Right' : 'Left'}</strong>
              </div>
              <Analysis key={index} data={match.data} />
            </section>
          )}
        </>
      )}
    </section>
  );
}

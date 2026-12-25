'use client';

import { useMemo, useState } from 'react';
import { analyze, ask, eligible, type Entry, type Mode } from '@/lib/insights/engine';
import { atlas } from '@/lib/insights/example';
import { attributed, type Scan } from '@/lib/insights/history';
import s from './insights.module.css';

type Summary = ReturnType<typeof analyze>;
type Metric = Summary['metrics'][number];
const modes: Mode[] = ['1v1', 'Co-op'];
const fmt = (v: number, unit: string) => String(+v.toFixed(1)) + unit;
const date = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

function Trend({ rows, summary, mode }: { rows: Entry[]; summary: Summary; mode: Mode }) {
  const [key, setKey] = useState('accuracy');
  const [highlight, inspect] = useState<number>();
  const metric = summary.metrics.find((m) => m.id === key) ?? summary.metrics[0];
  // Align blocks from the newest match, keeping a short first block visibly separate.
  const blocks = useMemo(() => {
    const size = rows.length >= 20 ? 10 : 1;
    const blocks = [];
    for (let end = rows.length; end > 0 && blocks.length < 10; end -= size) {
      const first = Math.max(0, end - size);
      const bin = rows.slice(first, end);
      const values = analyze(bin, mode).metrics;
      blocks.unshift({
        first: first + 1,
        end,
        days: [bin[0].playedOn, bin[bin.length - 1].playedOn],
        values,
      });
    }
    return blocks;
  }, [rows, mode]);
  if (!metric)
    return (
      <p>There aren’t enough readable numbers to compare yet. Check your scans for missing rows.</p>
    );
  const unit = metric.unit;
  const points = blocks.map((b) => ({ ...b, metric: b.values.find((m) => m.id === metric.id) }));
  const last = points.length - 1;
  const index = highlight ?? last;
  const current = points[index] ?? points[last];
  const scale =
    unit === '%' ? 100 : Math.max(1, ...points.map((b) => b.metric?.value ?? 0), metric.value);
  const delta =
    metric.recent !== null && metric.prior !== null
      ? +(metric.recent - metric.prior).toFixed(1)
      : null;
  return (
    <section className={s.trend}>
      <div className={s.chartTop}>
        <h3>Form over time</h3>
        <select
          aria-label="Trend metric"
          value={metric.id}
          onChange={(e) => {
            setKey(e.target.value);
            inspect(undefined);
          }}
        >
          {summary.metrics.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      <div className={s.figure}>
        <div>
          {delta === null ? (
            <h4>
              {fmt(metric.value, unit)} <span>overall</span>
            </h4>
          ) : (
            <h4>
              {fmt(metric.prior!, unit)} <span>→</span> {fmt(metric.recent!, unit)}
            </h4>
          )}
          <p>
            {delta === null
              ? metric.detail
              : (delta > 0 ? '+' : '') +
                delta +
                (unit === '%' ? ' percentage points' : '') +
                ' · Last 10 vs previous 10'}
          </p>
        </div>
        {delta !== null && (
          <div className={s.baseline}>
            <strong>{fmt(metric.value, unit)}</strong>
            <span>Overall · {metric.n} matches</span>
          </div>
        )}
      </div>
      <div className={s.plot} aria-label={metric.label + ' by match range'} role="group">
        <div className={s.guide} style={{ bottom: (100 * metric.value) / scale + '%' }} />
        {points.map(({ first, end, metric: point }, i) => {
          const range = first === end ? String(end) : first + '–' + end;
          const value = point ? fmt(point.value, unit) : 'No data';
          return (
            <button
              key={end}
              type="button"
              aria-label={'Matches ' + range + ', ' + value}
              aria-pressed={i === index}
              onClick={() => inspect(i)}
            >
              <b
                style={{ height: point ? (100 * point.value) / scale + '%' : '0' }}
                data-missing={!point}
              >
                <span>{point ? fmt(point.value, unit) : '–'}</span>
              </b>
              <small>{end}</small>
            </button>
          );
        })}
      </div>
      <div className={s.axis}>
        <span>
          {rows.length >= 20 ? 'Matches in groups of 10' : 'Latest matches'} · Oldest first
        </span>
        <span>Overall</span>
      </div>
      <div className={s.readout} aria-live="polite">
        <strong>
          {current.first === current.end
            ? 'Match ' + current.end
            : 'Matches ' + current.first + '–' + current.end}
        </strong>
        <span>
          {current.metric
            ? fmt(current.metric.value, unit) + ' · ' + current.metric.detail
            : 'No usable values in this period.'}
        </span>
        <small>
          {date(current.days[0])}
          {current.days[0] !== current.days[1] ? ' – ' + date(current.days[1]) : ''}
        </small>
      </div>
    </section>
  );
}

function Questions({
  rows,
  mode,
  suggestions,
}: {
  rows: Entry[];
  mode: Mode;
  suggestions: string[];
}) {
  const [question, write] = useState('');
  const [answered, show] = useState('');
  const answer = answered ? ask(rows, mode, answered) : '';
  function submit(q: string) {
    if (q.trim()) {
      show(q.trim());
      write('');
    }
  }
  return (
    <section className={s.qa}>
      <h3>Ask eFTBL</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(question);
        }}
      >
        <input
          type="text"
          maxLength={240}
          aria-label="Ask about your matches"
          placeholder="What should I work on?"
          value={question}
          onChange={(e) => write(e.target.value)}
        />
        <button disabled={!question.trim()}>
          Ask <span aria-hidden="true">↗</span>
        </button>
      </form>
      <div aria-live="polite">
        {answered && (
          <div className={s.answer}>
            <strong>{answered}</strong>
            <p>{answer}</p>
          </div>
        )}
      </div>
      <div className={s.suggestions}>
        {suggestions.slice(0, 4).map((q) => (
          <button key={q} onClick={() => submit(q)}>
            {q}
          </button>
        ))}
      </div>
      <p className={s.note}>
        Answers use supported questions about this {mode} history. All calculations run in your
        browser.
      </p>
    </section>
  );
}

function Breakdown({ summary }: { summary: Summary }) {
  const value = (m: Metric, n: number | null, count: number) =>
    n === null ? (
      '–'
    ) : (
      <>
        {fmt(n, m.unit)} <small>({count})</small>
      </>
    );
  return (
    <details className={s.details}>
      <summary>All stats &amp; calculations</summary>
      <p>
        Numbers in brackets show how many matches contributed. Rates use combined totals.
        Comparisons need 20 matches and at least five usable matches in each group of ten.
      </p>
      <div className={s.wide}>
        <table>
          <thead>
            <tr>
              <th>Stat</th>
              <th>All</th>
              <th>Previous 10</th>
              <th>Last 10</th>
            </tr>
          </thead>
          <tbody>
            {summary.metrics.map((m) => (
              <tr key={m.id}>
                <th>
                  {m.label}
                  <small>{m.detail}</small>
                </th>
                <td>{value(m, m.value, m.n)}</td>
                <td>{value(m, m.prior, m.priorN)}</td>
                <td>{value(m, m.recent, m.recentN)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {summary.notes.map((n) => (
        <p key={n}>{n}</p>
      ))}
    </details>
  );
}

export default function Insights({
  history,
  testing = false,
  openMatch,
}: {
  history: Scan[];
  testing?: boolean;
  openMatch: (at?: number) => void;
}) {
  const [demo, example] = useState(!testing && !history.length);
  const personal = useMemo(() => history.filter(attributed), [history]);
  const [mode, choose] = useState<Mode>(personal[0]?.data.mode ?? '1v1');
  const [length, selectLength] = useState('all');
  const lengths = [
    ...new Set(
      personal.filter((r) => r.data.mode === mode).map((r) => String(r.minutes ?? 'unknown')),
    ),
  ].sort((a, b) => parseInt(a) - parseInt(b));
  const source = useMemo(
    () =>
      demo
        ? atlas
        : length === 'all'
          ? personal
          : personal.filter((r) => String(r.minutes ?? 'unknown') === length),
    [demo, length, personal],
  );
  const rows = useMemo(() => eligible(source, mode), [source, mode]);
  const summary = useMemo(() => analyze(source, mode), [source, mode]);
  const { record } = summary;
  return (
    <section className={s.insights} aria-label="Player insights">
      <div className={s.source}>
        {testing ? (
          <strong>Test history</strong>
        ) : (
          <select
            aria-label="Match history"
            value={demo ? 'sample' : 'mine'}
            onChange={(e) => {
              selectLength('all');
              example(e.target.value === 'sample');
              choose((e.target.value === 'mine' && personal[0]?.data.mode) || '1v1');
            }}
          >
            <option value="mine">My scans</option>
            <option value="sample">Atlas · Example</option>
          </select>
        )}
        <div>
          {modes.map((m) => (
            <button
              key={m}
              aria-pressed={m === mode}
              onClick={() => {
                choose(m);
                selectLength('all');
              }}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      {demo && (
        <p className={s.demo}>Fictional match history · Atlas’s stats stay separate from yours.</p>
      )}
      {!demo && lengths.length > 1 && (
        <div className={s.duration}>
          <select
            aria-label="Match length"
            value={length}
            onChange={(e) => selectLength(e.target.value)}
          >
            <option value="all">All lengths</option>
            {lengths.map((n) => (
              <option key={n} value={n}>
                {n === 'unknown' ? 'Unspecified' : n + ' minutes'}
              </option>
            ))}
          </select>
          {length === 'all' && (
            <p>
              Longer games give you more time to score. Choose one length for a fairer comparison.
            </p>
          )}
        </div>
      )}
      {!demo && history.length > personal.length && (
        <p className={s.demo}>
          {history.length - personal.length} scans excluded. Select your name and match date in the
          match report. Co-op team totals stay separate.
        </p>
      )}
      {!rows.length ? (
        <div className={s.empty}>
          <h3>No personal {mode} matches yet.</h3>
          <p>
            Scan {mode === '1v1' ? 'a match stats screen' : 'an individual co-op stats screen'} and
            confirm which column is yours. We’ll start with your first match.
          </p>
          <button onClick={() => openMatch()}>View match reports →</button>
        </div>
      ) : (
        <>
          <div className={s.record}>
            <h2>
              {rows.length} {rows.length === 1 ? 'match' : 'matches'}
              <span>.</span>
            </h2>
            {record && (
              <strong>
                {record.wins}W · {record.draws}D · {record.losses}L
              </strong>
            )}
            <p>
              {date(rows[0].playedOn)}
              {rows.length > 1 ? ' – ' + date(rows[rows.length - 1].playedOn) : ''}
              {!record && mode === 'Co-op' ? ' · Individual stats only' : ''}
            </p>
          </div>
          <Trend
            key={'trend' + mode + length + String(demo)}
            rows={rows}
            summary={summary}
            mode={mode}
          />
          <div className={s.observations}>
            {summary.insights.map((insight, i) => (
              <article key={i}>
                <span>0{i + 1}</span>
                <div>
                  <h4>{insight.title}</h4>
                  <p>{insight.body}</p>
                </div>
              </article>
            ))}
          </div>
          <Questions
            key={'qa' + mode + length + String(demo)}
            rows={rows}
            mode={mode}
            suggestions={summary.suggestions}
          />
          <Breakdown summary={summary} />
          <details className={s.details}>
            <summary>Match log ({rows.length})</summary>
            <p>Match numbers follow the played date. For the same day, earlier saves come first.</p>
            <div className={s.log}>
              {rows
                .map(({ at, playedOn, self, data }, i) => {
                  const label = (
                    <>
                      <span>{i + 1}</span>
                      <span>{date(playedOn)}</span>
                      <strong>
                        {data.names[self]}
                        {mode === '1v1' ? ' vs ' + data.names[1 - self] : ''}
                      </strong>
                      <span>
                        {mode === '1v1'
                          ? (data.score[self] ?? '–') + ' – ' + (data.score[1 - self] ?? '–')
                          : (data.stats.goals?.[self] ?? '–') +
                            ' G · ' +
                            (data.stats.assists?.[self] ?? '–') +
                            ' A'}
                      </span>
                    </>
                  );
                  return demo ? (
                    <div key={at}>{label}</div>
                  ) : (
                    <button key={at} onClick={() => openMatch(at)}>
                      {label}
                    </button>
                  );
                })
                .reverse()}
            </div>
          </details>
        </>
      )}
    </section>
  );
}

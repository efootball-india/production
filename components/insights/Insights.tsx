'use client';

import { useMemo, useRef, useState } from 'react';
import { analyze, ask, eligible, type Entry, type Mode } from '@/lib/insights/engine';
import { atlas } from '@/lib/insights/example';
import { attributed, type Scan } from '@/lib/insights/history';
import Dashboard from './Dashboard';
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

function Breakdown({ summary, select }: { summary: Summary; select: (id: string) => void }) {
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
                  <button className={s.link} onClick={() => select(m.id)}>
                    {m.label} ↗
                  </button>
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
  lab = false,
  openMatch,
}: {
  history: Scan[];
  testing?: boolean;
  lab?: boolean;
  openMatch: (at?: number) => void;
}) {
  const [demo, example] = useState(!testing && !history.length);
  const personal = useMemo(() => history.filter(attributed), [history]);
  const [mode, choose] = useState<Mode>(personal[0]?.data.mode ?? '1v1');
  const [length, selectLength] = useState('all');
  const [period, periodChange] = useState(0);
  const [metricId, chooseMetric] = useState('');
  const log = useRef<HTMLDetailsElement>(null);
  const showLog = () => {
    if (!log.current) return;
    log.current.open = true;
    log.current.querySelector('summary')?.focus({ preventScroll: true });
    log.current.scrollIntoView({ block: 'start' });
  };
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
  const all = useMemo(() => eligible(source, mode), [source, mode]);
  const selectedPeriod = period >= all.length ? 0 : period;
  const rows = useMemo(
    () => (selectedPeriod ? all.slice(-selectedPeriod) : all),
    [all, selectedPeriod],
  );
  const summary = useMemo(() => analyze(rows, mode), [rows, mode]);
  const name = rows[0]?.data.names[rows[0].self];
  const title = lab
    ? 'Atlas FC'
    : demo
      ? 'Atlas'
      : name &&
          rows.every((r) => r.data.names[r.self] === name) &&
          !/^(left side|right side|player \d+)$/i.test(name)
        ? name
        : 'Your performance';
  return (
    <section className={s.insights} aria-label="Player insights">
      {!lab && (
        <div className={s.source}>
          {testing ? (
            <strong>Test history</strong>
          ) : (
            <div className={s.switcher} role="group" aria-label="Match history">
              {[false, true].map((sample) => (
                <button
                  key={String(sample)}
                  aria-pressed={sample === demo}
                  onClick={() => {
                    selectLength('all');
                    periodChange(0);
                    example(sample);
                    choose((!sample && personal[0]?.data.mode) || '1v1');
                  }}
                >
                  {sample ? 'Atlas example' : 'My scans'}
                </button>
              ))}
            </div>
          )}
          <div className={s.switcher} role="group" aria-label="Game mode">
            {modes.map((m) => (
              <button
                key={m}
                aria-pressed={m === mode}
                onClick={() => {
                  choose(m);
                  periodChange(0);
                  selectLength('all');
                }}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      )}
      {demo && (
        <p className={s.demo}>Fictional match history · Atlas’s stats stay separate from yours.</p>
      )}
      {!demo && lengths.length > 1 && (
        <div className={s.duration}>
          <div className={s.switcher} role="group" aria-label="Match length">
            {['all', ...lengths].map((n) => (
              <button
                key={n}
                aria-pressed={length === n}
                onClick={() => {
                  selectLength(n);
                  periodChange(0);
                }}
              >
                {n === 'all' ? 'All lengths' : n === 'unknown' ? 'Unspecified' : n + ' min'}
              </button>
            ))}
          </div>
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
          <Dashboard
            key={mode + length + String(demo)}
            rows={rows}
            mode={mode}
            title={title}
            atlas={lab || demo}
            open={demo ? undefined : openMatch}
            period={selectedPeriod}
            setPeriod={periodChange}
            all={all.length}
            summary={summary}
            metricId={metricId}
            chooseMetric={chooseMetric}
            showLog={showLog}
          />
          <div className={s.observations}>
            <h3>Match analysis</h3>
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
          <Breakdown summary={summary} select={chooseMetric} />
          <details ref={log} className={s.details}>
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

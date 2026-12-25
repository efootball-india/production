'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  analyze,
  compareTeams,
  matchFacts,
  metricForMatch,
  metricSeries,
  type Entry,
  type Metric,
  type Mode,
} from '@/lib/insights/engine';
import s from './insights.module.css';

type Summary = ReturnType<typeof analyze>;
type Fact = ReturnType<typeof matchFacts>;
type Series = ReturnType<typeof metricSeries>;
type Comparisons = ReturnType<typeof compareTeams>;
type Open = (at: number) => void;
type Select = (metric: Metric) => void;
const shortDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const date = (row: Entry) => shortDate.format(new Date(row.playedOn + 'T12:00:00Z'));
const fmt = (m: Pick<Metric, 'value' | 'unit'>) => m.value.toLocaleString('en-GB') + m.unit;
const signed = (v: number) => (v > 0 ? '+' : '') + v;
const outcome = { W: 'Win', L: 'Loss', D: 'Draw' };
const short: Record<string, string> = {
  accuracy: 'Shot accuracy',
  passing: 'Pass completion',
  goals: 'Goals',
  shots: 'Shots',
  onTarget: 'Shots on target',
  conversion: 'Shot conversion',
  possession: 'Possession',
  completed: 'Completed passes',
  passes: 'Passes',
  interceptions: 'Interceptions',
  tackles: 'Tackles',
  corners: 'Corners',
  crosses: 'Crosses',
  offsides: 'Offsides',
  fouls: 'Fouls',
  saves: 'Saves',
  conceded: 'Conceded',
  freeKicks: 'Free kicks',
  shotsAgainst: 'Shots faced',
  blocks: 'Blocks',
  clearances: 'Clearances',
  dribbles: 'Dribbles',
  assists: 'Assists',
};
const rangeLabel = (first: number, end: number) =>
  first + 1 === end ? String(end) : first + 1 + '–' + end;
function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return (
    <svg
      className={s.arrow}
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d={diagonal ? 'M3 13 13 3M3.5 3H13v9.5' : 'M2 8h12M8 2l6 6-6 6'}
        stroke="currentColor"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function Crest({ atlas }: { atlas: boolean }) {
  return (
    <svg className={s.crest} viewBox="0 0 64 76" aria-hidden="true">
      <path fill="currentColor" d="M32 1 62 9v29q0 23-30 37Q2 61 2 38V9z" />
      <path fill="var(--turf)" d="M32 5 58 12v26q0 20-26 33Q6 58 6 38V12z" />
      <path
        stroke="currentColor"
        strokeWidth="1.6"
        fill="none"
        d="M32 9 54 15v23q0 17-22 29Q10 55 10 38V15z"
      />
      {atlas ? (
        <path
          fill="currentColor"
          d="m14 46 18-29 18 29h-9l-9-16-5 9h6l4 7H23l-4 6zM23 50h18l-9 9z"
        />
      ) : (
        <g fill="currentColor">
          <path d="M16 24h32l-3 7H13zM14 35h27l-3 7H14zM17 46h19l-3 7H22z" />
        </g>
      )}
    </svg>
  );
}

function ScoreRing({
  record,
  metric,
  select,
}: {
  record: NonNullable<Summary['record']>;
  metric: Metric;
  select: Select;
}) {
  const results = [
    ['W', 'Wins', record.wins],
    ['D', 'Draws', record.draws],
    ['L', 'Losses', record.losses],
  ] as const;
  const parts = results.filter((r) => r[2]);
  const gap = parts.length === 1 ? 0 : Math.min(1.2, ...parts.map((r) => (r[2] * 45) / metric.n));
  return (
    <button
      className={s.ringBlock}
      aria-haspopup="dialog"
      onClick={() => select(metric)}
      aria-label={'Win rate ' + fmt(metric) + '. ' + metric.detail + '. View trend'}
    >
      <span className={s.ring}>
        <svg viewBox="0 0 110 110" aria-hidden="true">
          {parts.map(([id, , n], i) => {
            const length = (n * 100) / metric.n;
            const start = (parts.slice(0, i).reduce((v, r) => v + r[2], 0) * 100) / metric.n;
            return (
              <circle
                key={id}
                data-result={id}
                cx="55"
                cy="55"
                r="49"
                pathLength="100"
                strokeWidth="8"
                fill="none"
                stroke="currentColor"
                strokeDasharray={length - gap + ' ' + (100 - length + gap)}
                strokeDashoffset={-start - gap / 2}
                transform="rotate(-90 55 55)"
              />
            );
          })}
        </svg>
        <span>
          <b data-long={fmt(metric).length > 4}>{fmt(metric)}</b>
          <small>
            Win rate <Arrow diagonal />
          </small>
        </span>
      </span>
      <span className={s.legend}>
        {results.map(([id, label, count]) => (
          <span key={id}>
            <i data-result={id} />
            {label}
            <b>{count}</b>
          </span>
        ))}
      </span>
    </button>
  );
}

function Form({ facts, open }: { facts: Fact[]; open?: Open }) {
  const [hover, setHover] = useState<number>();
  const recent = facts.slice(-10);
  const row = recent.find((f) => f.entry.at === hover) ?? recent[recent.length - 1];
  function title(f: Fact) {
    const { data, self } = f.entry;
    return (
      date(f.entry) +
      ' · ' +
      data.names[self] +
      ' ' +
      (f.goals ?? '–') +
      '–' +
      (f.against ?? '–') +
      ' ' +
      data.names[1 - self]
    );
  }
  return (
    <section className={s.form}>
      <div>
        <span className={s.cap}>Recent form</span>
        <span>
          Latest <Arrow />
        </span>
      </div>
      <div className={s.sequence} onMouseLeave={() => setHover(undefined)}>
        {recent.map((f) => (
          <button
            key={f.entry.at}
            data-result={f.result ?? 'missing'}
            aria-label={(f.result ? outcome[f.result] : 'Unscored') + ', ' + title(f)}
            onMouseEnter={() => setHover(f.entry.at)}
            onFocus={() => setHover(f.entry.at)}
            onBlur={() => setHover(undefined)}
            onClick={() => (open ? open(f.entry.at) : setHover(f.entry.at))}
          >
            {f.result ?? '–'}
          </button>
        ))}
      </div>
      <p>{title(row)}</p>
    </section>
  );
}

function Pitch() {
  return (
    <svg viewBox="0 0 760 400" className={s.pitch} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M3 3H757V397H3zM380 3v394M3 87h112v226H3M3 153h40v94H3M757 87H645v226h112M757 153h-40v94h40" />
        <circle cx="380" cy="200" r="64" />
        <circle cx="380" cy="200" r="3" />
        <path d="M115 154a58 58 0 0 1 0 92m530-92a58 58 0 0 0 0 92" />
      </g>
    </svg>
  );
}

type OverviewProps = {
  rows: Entry[];
  all: number;
  title: string;
  atlas: boolean;
  mode: Mode;
  summary: Summary;
  facts: Fact[];
  period: number;
  setPeriod: (n: number) => void;
  select: Select;
  open?: Open;
};
function Overview({
  rows,
  all,
  title,
  atlas,
  mode,
  summary,
  facts,
  period,
  setPeriod,
  select,
  open,
}: OverviewProps) {
  const { record, metrics } = summary;
  const win = metrics.find((m) => m.id === 'winRate');
  const complete = facts.filter((f) => f.result);
  const scored = complete.reduce((sum, f) => sum + f.goals!, 0);
  const conceded = complete.reduce((sum, f) => sum + f.against!, 0);
  const first = rows[0],
    last = rows[rows.length - 1];
  const oneYear = first.playedOn.slice(0, 4) === last.playedOn.slice(0, 4);
  const periodLabel =
    (first.playedOn !== last.playedOn
      ? date(first) + (oneYear ? '' : ' ' + first.playedOn.slice(0, 4)) + ' – '
      : '') +
    date(last) +
    ' ' +
    last.playedOn.slice(0, 4);
  return (
    <section className={s.overview} aria-label="Performance summary">
      <Pitch />
      <div className={s.team}>
        <Crest atlas={atlas} />
        <div className={s.name}>
          <h2>{title}</h2>
          <p>
            {rows.length} {rows.length === 1 ? 'match' : 'matches'} · {periodLabel}
          </p>
        </div>
        {all > 10 && (
          <div className={s.period} role="group" aria-label="Match period">
            {[0, 20, 10]
              .filter((n) => n < all)
              .map((n) => (
                <button key={n} aria-pressed={period === n} onClick={() => setPeriod(n)}>
                  {n ? 'Last ' + n : 'All ' + all}
                </button>
              ))}
          </div>
        )}
      </div>
      {win && record ? (
        <>
          <div className={s.scoreboard}>
            <ScoreRing record={record} metric={win} select={select} />
            <div className={s.goals}>
              {[
                [scored, 'Goals for'],
                [conceded, 'Against'],
                [signed(scored - conceded), 'Goal diff.'],
              ].map(([v, l]) => (
                <div key={l} data-negative={l === 'Goal diff.' && scored < conceded}>
                  <b>{v}</b>
                  <span>{l}</span>
                </div>
              ))}
            </div>
            <Form facts={facts} open={open} />
          </div>
          {win.n !== rows.length && (
            <p className={s.coverage}>
              Results and goal totals use the {win.n} matches with a complete score.
            </p>
          )}
        </>
      ) : (
        <div className={s.alternate}>
          <p>
            {mode === 'Co-op'
              ? 'Individual performance · Co-op scores don’t identify your team.'
              : 'No complete scores yet. Available stats are shown below.'}
          </p>
        </div>
      )}
    </section>
  );
}

function Spark({ series, metric }: { series: Series; metric: Metric }) {
  const values = series.map((p) => p.metrics.find((m) => m.id === metric.id)?.value);
  const valid = values.filter((v): v is number => v != null);
  if (valid.length < 2) return null;
  const lo = Math.min(...valid),
    hi = Math.max(...valid);
  const y = (v: number) => (hi === lo ? 20 : 34 - (28 * (v - lo)) / (hi - lo));
  const x = (i: number) => 4 + (i * 108) / (series.length - 1);
  const path = values
    .map((v, i) => (v == null ? '' : (values[i - 1] == null ? 'M' : 'L') + x(i) + ' ' + y(v)))
    .join(' ');
  return (
    <svg className={s.spark} viewBox="0 0 116 40" aria-hidden="true">
      {valid.length === values.length && (
        <path d={path + ' L112 40 H4 Z'} fill="currentColor" opacity=".1" />
      )}
      <path
        d={path}
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
      {values.map(
        (v, i) =>
          v != null &&
          (values[i + 1] == null || values[i - 1] == null) && (
            <circle
              key={i}
              cx={x(i)}
              cy={y(v)}
              r={i === values.length - 1 ? 3 : 2}
              fill="currentColor"
            />
          ),
      )}
    </svg>
  );
}

function Highlights({
  metrics,
  series,
  select,
  mode,
}: {
  metrics: Metric[];
  series: Series;
  select: Select;
  mode: Mode;
}) {
  const ids =
    mode === '1v1'
      ? ['goals', 'accuracy', 'passing', 'possession']
      : ['goals', 'assists', 'rating', 'passing', 'accuracy'];
  const ordered = [...new Set([...ids, ...metrics.map((m) => m.id)])]
    .flatMap((id) => metrics.filter((m) => m.id === id))
    .slice(0, 4);
  if (!ordered.length) return null;
  return (
    <div className={s.highlights}>
      {ordered.map((m) => (
        <button key={m.id} aria-haspopup="dialog" onClick={() => select(m)}>
          <span>
            {m.id === 'possession' ? 'Possession' : m.label} <Arrow diagonal />
          </span>
          <div>
            <b>{fmt(m)}</b>
            <Spark series={series} metric={m} />
          </div>
        </button>
      ))}
    </div>
  );
}

const areas = [
  {
    name: 'Attack',
    ids: ['goals', 'shots', 'onTarget', 'accuracy', 'conversion', 'corners', 'offsides'],
  },
  { name: 'Passing', ids: ['possession', 'passes', 'completed', 'passing', 'crosses', 'dribbles'] },
  {
    name: 'Defence',
    ids: ['tackles', 'interceptions', 'saves', 'fouls', 'blocks', 'clearances', 'freeKicks'],
  },
];
function Comparison({
  rows,
  summary,
  comparison,
  select,
  title,
}: {
  rows: Entry[];
  summary: Summary;
  comparison: Comparisons;
  select: Select;
  title: string;
}) {
  const [choice, pick] = useState('Attack');
  const groups = areas
    .map((a) => ({ ...a, list: a.ids.flatMap((id) => comparison.filter((m) => m.id === id)) }))
    .filter((a) => a.list.length);
  const group = groups.find((g) => g.name === choice) ?? groups[0];
  if (!group)
    return (
      <section className={s.panel}>
        <h3>Individual stats</h3>
        {summary.metrics.length === 0 && (
          <p className={s.note}>There are no readable values for this selection.</p>
        )}
        {summary.metrics.slice(0, 8).map((m) => (
          <button className={s.individual} key={m.id} onClick={() => select(m)}>
            {m.label}
            <b>
              {fmt(m)} <Arrow diagonal />
            </b>
          </button>
        ))}
      </section>
    );
  return (
    <section className={s.panel}>
      <div className={s.panelHead}>
        <h3>Team comparison</h3>
        <div className={s.switcher} role="group" aria-label="Compare by category">
          {groups.map((g) => (
            <button aria-pressed={g === group} key={g.name} onClick={() => pick(g.name)}>
              {g.name}
            </button>
          ))}
        </div>
      </div>
      <div className={s.sides}>
        <strong>{title}</strong>
        <span>Per match</span>
        <strong>Opponents</strong>
      </div>
      {group.list.map((stat) => {
        const total = stat.mine + stat.rival;
        const m = summary.metrics.find((m) => m.id === stat.id)!;
        return (
          <button
            className={s.stat}
            key={stat.id}
            aria-label={
              (short[stat.id] ?? stat.label) +
              ', ' +
              fmt({ value: stat.mine, unit: stat.unit }) +
              ' versus ' +
              fmt({ value: stat.rival, unit: stat.unit }) +
              '. Open ' +
              m.label
            }
            onClick={() => select(m)}
          >
            <span>{fmt({ value: stat.mine, unit: stat.unit })}</span>
            <b aria-hidden="true">
              <i style={{ width: (total ? (100 * stat.mine) / total : 0) + '%' }} />
            </b>
            <em>{short[stat.id] ?? stat.label}</em>
            <b aria-hidden="true">
              <i style={{ width: (total ? (100 * stat.rival) / total : 0) + '%' }} />
            </b>
            <span>{fmt({ value: stat.rival, unit: stat.unit })}</span>
          </button>
        );
      })}
      {group.list.some((m) => m.n !== rows.length) && (
        <p className={s.note}>Each comparison uses only matches with values for both teams.</p>
      )}
    </section>
  );
}

function Game({ fact, open, metric }: { fact: Fact; open?: Open; metric?: Metric }) {
  const { entry, result, goals, against, assists } = fact;
  const other =
    entry.data.mode === '1v1' ? entry.data.names[1 - entry.self] : entry.data.names[entry.self];
  const value = metric && metricForMatch(entry, metric.id);
  const content = (
    <>
      <span className={s.marker} data-result={result ?? 'missing'}>
        {result ?? (entry.data.mode === 'Co-op' ? 'C' : '–')}
      </span>
      <span className={s.gameName}>
        {other}
        <small>{date(entry)}</small>
      </span>
      <strong>
        {entry.data.mode === '1v1'
          ? (goals ?? '–') + ' – ' + (against ?? '–')
          : (goals ?? '–') + ' G · ' + (assists ?? '–') + ' A'}
      </strong>
      {metric && metric.id !== 'winRate' && (
        <span className={s.matchValue}>{value ? fmt(value) : '–'}</span>
      )}
      {open && <Arrow diagonal />}
    </>
  );
  return open ? (
    <button className={s.game} onClick={() => open(entry.at)}>
      {content}
    </button>
  ) : (
    <div className={s.game}>{content}</div>
  );
}

function MetricDialog({
  metric,
  paired,
  series,
  facts,
  open,
  close,
}: {
  metric: Metric;
  paired?: Comparisons[number];
  series: Series;
  facts: Fact[];
  open?: Open;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(series.length - 1);
  const points = series.map((block) => block.metrics.find((m) => m.id === metric.id));
  const scale = metric.unit === '%' ? 100 : Math.max(1, ...points.map((m) => m?.value ?? 0));
  const selected = series[index] ?? series[series.length - 1];
  const point = selected.metrics.find((m) => m.id === metric.id);
  useEffect(() => {
    const el = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    el.showModal();
    return () => {
      el.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-label={metric.label + ' details'}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className={s.modal}>
        <header className={s.panelHead}>
          <h3>{metric.label}</h3>
          <button aria-label="Close details" className={s.close} onClick={close}>
            ×
          </button>
        </header>
        <div className={s.metricValue}>
          <b>{fmt(metric)}</b> <span>{metric.detail}</span>
        </div>
        {metric.recent !== null && metric.prior !== null && (
          <p className={s.note}>
            Last 10{' '}
            <b>
              {metric.recent}
              {metric.unit}
            </b>{' '}
            · Previous 10{' '}
            <b>
              {metric.prior}
              {metric.unit}
            </b>
          </p>
        )}
        {paired && (
          <div className={s.paired}>
            <b>Your side {fmt({ value: paired.mine, unit: paired.unit })}</b>
            <b>Opponents {fmt({ value: paired.rival, unit: paired.unit })}</b>
            <span>
              {paired.n} {paired.n === 1 ? 'match' : 'matches'} with both values
            </span>
          </div>
        )}
        <div className={s.plot} role="group" aria-label="Choose a match range">
          <div className={s.guide} style={{ bottom: (100 * metric.value) / scale + '%' }} />
          {series.map(({ first, end }, i) => {
            const value = points[i],
              label = rangeLabel(first, end);
            return (
              <button
                key={end}
                aria-label={'Matches ' + label + ', ' + (value ? fmt(value) : 'No data')}
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
              >
                <b
                  data-missing={!value}
                  style={{ height: (value ? (100 * value.value) / scale : 0) + '%' }}
                >
                  <span>{value ? fmt(value) : '–'}</span>
                </b>
                <small>{end}</small>
              </button>
            );
          })}
        </div>
        <div className={s.axis}>
          <span>Match number · oldest first</span>
          <span>Overall</span>
        </div>
        <div className={s.readout} aria-live="polite">
          <strong>
            {(selected.first + 1 === selected.end ? 'Match ' : 'Matches ') +
              rangeLabel(selected.first, selected.end)}
          </strong>
          <span>
            {point ? fmt(point) + ' · ' + point.detail : 'No usable values in this period.'}
          </span>
        </div>
        {facts
          .slice(selected.first, selected.end)
          .reverse()
          .map((f) => (
            <Game
              fact={f}
              key={f.entry.at}
              metric={metric}
              open={
                open
                  ? (at) => {
                      close();
                      open(at);
                    }
                  : undefined
              }
            />
          ))}
      </div>
    </dialog>
  );
}

export default function Dashboard({
  rows,
  mode,
  title,
  atlas,
  open,
  period,
  setPeriod,
  all,
  summary,
  metricId,
  chooseMetric,
  showLog,
}: {
  rows: Entry[];
  mode: Mode;
  title: string;
  atlas: boolean;
  open?: Open;
  period: number;
  setPeriod: (n: number) => void;
  all: number;
  summary: Summary;
  metricId: string;
  chooseMetric: (id: string) => void;
  showLog: () => void;
}) {
  const facts = useMemo(() => rows.map(matchFacts), [rows]);
  const series = useMemo(() => metricSeries(rows), [rows]);
  const comparison = useMemo(() => (mode === '1v1' ? compareTeams(rows) : []), [rows, mode]);
  const metric = summary.metrics.find((m) => m.id === metricId);
  const select = (m: Metric) => chooseMetric(m.id);
  return (
    <>
      <Overview
        {...{ rows, all, title, atlas, mode, summary, facts, period, setPeriod, select, open }}
      />
      <Highlights {...{ series, select, mode }} metrics={summary.metrics} />
      <div className={s.grid}>
        <Comparison {...{ rows, summary, comparison, select, title }} />
        <section className={s.panel}>
          <div className={s.panelHead}>
            <h3>Recent matches</h3>
            <button className={s.link} onClick={showLog}>
              View all {rows.length} <Arrow />
            </button>
          </div>
          <div className={s.recent}>
            {facts
              .slice(-5)
              .reverse()
              .map((f) => (
                <Game key={f.entry.at} fact={f} open={open} />
              ))}
          </div>
        </section>
      </div>
      {metric && (
        <MetricDialog
          key={metric.id}
          paired={comparison.find(
            (m) => m.id === metric.id && areas.some((a) => a.ids.includes(m.id)),
          )}
          {...{ series, facts, open, metric }}
          close={() => chooseMetric('')}
        />
      )}
    </>
  );
}

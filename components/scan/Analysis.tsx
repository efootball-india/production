import { useState } from 'react';
import {
  available,
  keys,
  metrics,
  validNumber,
  type Key,
  type Report,
  type Value,
} from '@/lib/scan/report';
import s from './scan.module.css';

const short: Partial<Record<Key, string>> = {
  onTarget: 'On target',
  completed: 'Completed',
  possession: 'Possession',
  interceptions: 'Intercepts',
  corners: 'Corners',
  freeKicks: 'Free kicks',
};
const priority: Key[] = [
  'shots',
  'onTarget',
  'passes',
  'tackles',
  'interceptions',
  'possession',
  'dribbles',
  'goals',
  'assists',
  'completed',
];

function Radar({ data, selected }: { data: Report; selected: number }) {
  const single = data.names.length === 1;
  const ratings: Key[] = [
    'attack',
    'shooting',
    'passing',
    'movement',
    'defence',
    'teamwork',
    'positioning',
  ];
  const pool = single ? ratings : [...new Set([...priority, ...available(data)])];
  const axes = pool
    .flatMap((key) => {
      const row = data.stats[key];
      if (!row || row.some((n) => n === null)) return [];
      const own = row[selected]!;
      if (single) return own <= 100 ? [{ key, a: own / 100, b: 0 }] : [];
      const rest = row.reduce<number>((acc, v, i) => acc + (i === selected ? 0 : v!), 0);
      const total = own + rest;
      if (!total || row.length === 1) return [];
      const peer = rest / (row.length - 1);
      return [{ key, a: own / (own + peer), b: peer / (own + peer) }];
    })
    .slice(0, 6);
  const opponent = data.names.length > 2 ? 'Others’ average' : data.names[1 - selected];
  if (axes.length < 3)
    return (
      <div className={s.waiting}>
        {single
          ? 'To draw a solo chart, include at least three numeric skill ratings on a 0–100 scale.'
          : 'The spider chart needs three stats with values to compare across both sides.'}
      </div>
    );
  const point = (i: number, r: number) => {
    const angle = (Math.PI * 2 * i) / axes.length;
    return [180 + Math.sin(angle) * r, 146 - Math.cos(angle) * r].map((n) => +n.toFixed(2));
  };
  const polygon = (value: (i: number) => number) =>
    axes.map((_, i) => point(i, 112 * value(i)).join(',')).join(' ');
  return (
    <div className={s.radar}>
      <div className={s.legend}>
        <span>{data.names[selected]}</span>
        {!single && <span>{opponent}</span>}
      </div>
      <svg
        viewBox="0 0 360 292"
        role="img"
        aria-label={
          single
            ? data.names[selected] + ' skill ratings'
            : 'Performance comparison, ' + data.names[selected] + ' versus ' + opponent
        }
      >
        <title>{single ? 'Skill ratings out of 100' : 'Share of each stat'}</title>
        {[1, 0.75, 0.5, 0.25].map((r) => (
          <polygon
            key={r}
            points={polygon(() => r)}
            stroke="currentColor"
            strokeOpacity={r === 1 ? 0.36 : 0.17}
            fill="none"
          />
        ))}
        {axes.map(({ key }, i) => {
          const [x, y] = point(i, 112);
          const [tx, ty] = point(i, 136);
          const horizontal = Math.abs(tx - 180) > 40;
          const labelX = horizontal ? (tx < 180 ? 42 : 318) : tx;
          const labelY = horizontal ? ty + (ty < 146 ? -6 : 6) : ty;
          return (
            <g key={key}>
              <line x1="180" y1="146" x2={x} y2={y} stroke="currentColor" opacity=".19" />
              <text x={labelX} y={labelY + 4} textAnchor="middle">
                {(short[key] ?? metrics[key]).toUpperCase()}
              </text>
            </g>
          );
        })}
        {!single && (
          <polygon
            points={polygon((i) => axes[i].b)}
            stroke="currentColor"
            strokeWidth="1.8"
            strokeDasharray="5 3"
            fill="currentColor"
            fillOpacity=".045"
          />
        )}
        <g className={s.shape}>
          <polygon
            points={polygon((i) => axes[i].a)}
            fill="currentColor"
            fillOpacity=".25"
            stroke="currentColor"
            strokeWidth="2.6"
          />
          {axes.map(({ key, a }, i) => {
            const [x, y] = point(i, 112 * a);
            return (
              <circle
                key={key}
                cx={x}
                cy={y}
                r="4"
                fill="currentColor"
                stroke="var(--accent-ink)"
                strokeWidth="1.3"
              />
            );
          })}
        </g>
      </svg>
      <p>
        {single
          ? 'Numeric ratings shown on a 0–100 scale.'
          : 'Each axis compares the two values. Equal counts meet halfway.'}
        {data.names.length > 2 ? ' The dashed line uses the other players’ average.' : ''}
      </p>
    </div>
  );
}

function format(value: Value, key?: Key) {
  return value === null ? '–' : value + (key === 'possession' ? '%' : '');
}

export function Analysis({ data }: { data: Report }) {
  const [index, select] = useState(0);
  const selected = index < data.names.length ? index : 0;
  const isTeam = data.scope === 'teams';
  return (
    <>
      {isTeam ? (
        <div className={s.score}>
          <span>{data.names[0]}</span>
          <strong>
            {format(data.score[0])} <i>–</i> {format(data.score[1])}
          </strong>
          <span>{data.names[1]}</span>
        </div>
      ) : (
        <div className={s.chooser}>
          {data.score.every((n) => n !== null) && <strong>Score {data.score.join(' – ')}</strong>}
          <div>
            {data.names.map((n, i) => (
              <button key={i} aria-pressed={i === selected} onClick={() => select(i)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className={s.split}>
        <Radar data={data} selected={selected} />
        <div className={s.tableWrap}>
          <table>
            <thead>
              <tr>
                <th scope="col">{isTeam ? 'Team stats' : 'Player stats'}</th>
                {data.names.map((name, i) => (
                  <th key={i} scope="col" data-selected={i === selected}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {available(data).map((k) => (
                <tr key={k}>
                  <th scope="row">{metrics[k]}</th>
                  {data.stats[k]!.map((n, i) => (
                    <td data-selected={i === selected} key={i}>
                      {format(n, k)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Numeric({
  label,
  value,
  kind,
  update,
}: {
  label: string;
  value: Value;
  kind: Key | 'score';
  update: (v: Value) => void;
}) {
  return (
    <input
      aria-label={label}
      type="number"
      inputMode={kind === 'rating' ? 'decimal' : 'numeric'}
      min={0}
      step={kind === 'rating' ? 'any' : 1}
      max={kind === 'possession' ? 100 : kind === 'score' ? 99 : 9999}
      placeholder="–"
      value={value ?? ''}
      onChange={(e) => {
        const v = e.target.valueAsNumber;
        if (isNaN(v)) update(null);
        else if (validNumber(kind, v)) update(v);
      }}
    />
  );
}

export function EditReport({ value, change }: { value: Report; change: (r: Report) => void }) {
  const replace = <T,>(list: T[], i: number, v: T) => list.map((n, j) => (i === j ? v : n));
  return (
    <div className={s.edit}>
      <div className={s.editRow}>
        <label>
          Mode
          <select
            disabled={value.names.length !== 2}
            value={value.mode ?? ''}
            onChange={(e) => {
              const mode = e.target.value as Report['mode'];
              change({ ...value, mode, scope: mode === '1v1' ? 'teams' : value.scope });
            }}
          >
            <option value="" disabled>
              Choose mode
            </option>
            <option>1v1</option>
            <option>Co-op</option>
          </select>
        </label>
        {value.mode === 'Co-op' && value.names.length === 2 && (
          <label>
            Columns
            <select
              value={value.scope}
              onChange={(e) => change({ ...value, scope: e.target.value as Report['scope'] })}
            >
              <option value="teams">Team totals</option>
              <option value="players">Players</option>
            </select>
          </label>
        )}
        <div>
          Match score
          <div className={s.numbers}>
            {value.score.map((n, i) => (
              <Numeric
                key={i}
                label={'Score ' + (i + 1)}
                value={n}
                kind="score"
                update={(v) => change({ ...value, score: replace(value.score, i, v) })}
              />
            ))}
          </div>
        </div>
      </div>
      <div className={s.tableWrap}>
        <table>
          <thead>
            <tr>
              <th scope="col">Names</th>
              {value.names.map((name, i) => (
                <th key={i}>
                  <input
                    aria-label={'Name ' + (i + 1)}
                    value={name}
                    maxLength={32}
                    onChange={(e) =>
                      change({ ...value, names: replace(value.names, i, e.target.value) })
                    }
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {keys
              .filter((k) => value.stats[k])
              .map((k) => (
                <tr key={k}>
                  <th scope="row">{metrics[k]}</th>
                  {value.stats[k]!.map((n, i) => (
                    <td key={i}>
                      <Numeric
                        label={metrics[k] + ' ' + (i + 1)}
                        value={n}
                        kind={k}
                        update={(v) =>
                          change({
                            ...value,
                            stats: { ...value.stats, [k]: replace(value.stats[k]!, i, v) },
                          })
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <select
        aria-label="Add missing statistic"
        value=""
        onChange={(e) =>
          change({ ...value, stats: { ...value.stats, [e.target.value]: value.names.map(() => null) } })
        }
      >
        <option disabled value="">
          + Add missing stat
        </option>
        {keys
          .filter((k) => !value.stats[k])
          .map((k) => (
            <option key={k} value={k}>
              {metrics[k]}
            </option>
          ))}
      </select>
    </div>
  );
}

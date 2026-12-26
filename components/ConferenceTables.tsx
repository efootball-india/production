import {
  conferences,
  divisions,
  type competition,
  type Conference,
  type Phase,
  complete,
  aggregate,
} from '@/lib/conference';
import s from './Conference.module.css';

type State = ReturnType<typeof competition>;
export function Tables({
  state,
  c,
  names,
}: {
  state: State;
  c: Conference;
  names: Record<string, string>;
}) {
  const tiers = divisions(c);
  return (
    <>
      <p className={s.note}>
        A win earns 3 points and a draw earns 1. Ties go to goal difference, goals scored, then the
        higher seed.
      </p>
      <div className={s.tables}>
        {[...state.tables]
          .sort((a, b) => Number(b.league) - Number(a.league))
          .map((t) => (
            <div key={t.name}>
              <h3>{t.name}</h3>
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Player</th>
                    <th>P</th>
                    <th>GF</th>
                    <th>GD</th>
                    <th>Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {t.rows.map((row, i) => {
                    const rank = i + 1;
                    const tier = t.league
                      ? rank <= c.playoffs
                        ? 'Playoffs'
                        : 'Out'
                      : (tiers.find((d) => rank >= d.start && rank < d.start + d.size / 4)?.name ??
                        'Out');
                    return (
                      <tr key={row.id}>
                        <td>{rank}</td>
                        <td>
                          {names[row.id]}
                          <small>{tier}</small>
                        </td>
                        <td>{row.played}</td>
                        <td>{row.gf}</td>
                        <td>
                          {row.gd > 0 ? '+' : ''}
                          {row.gd}
                        </td>
                        <td>
                          <b>{row.points}</b>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
      </div>
    </>
  );
}

export function Brackets({
  state,
  c,
  names,
}: {
  state: State;
  c: Conference;
  names: Record<string, string>;
}) {
  const rounds = state.phases.filter((p) => p.round >= 3);
  return (
    <div className={s.tables}>
      {divisions(c).map((t) => {
        const champion = state.champions.find((x) => x.name === t.name);
        return (
          <section key={t.name}>
            <h3>{t.name}</h3>
            <p className={s.note}>
              {t.places} in each conference · {t.size} players
            </p>
            {champion && <strong className={s.champion}>★ {names[champion.id]}</strong>}
            {!rounds.length &&
              (c.finals === 'league' ? (
                <p className="mt-3">Top {c.playoffs} advance from the league.</p>
              ) : (
                <div className="mt-3">
                  {conferences.slice(0, t.size / 4).map((_, i) => {
                    const group = t.size === 4 ? i * 2 : [0, 2, 1, 3][i];
                    return (
                      <div key={i}>
                        {conferences[group]}
                        {t.start} vs {conferences[group ^ 1]}
                        {t.start + (t.size === 8 ? 1 : 0)}
                      </div>
                    );
                  })}
                </div>
              ))}
            {rounds.map((phase) => (
              <Round key={phase.round} phase={phase} section={t.name} names={names} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

function Round({
  phase,
  section,
  names,
}: {
  phase: Phase;
  section: string;
  names: Record<string, string>;
}) {
  const games = phase.games.filter((g) => g.section === section);
  if (!games.length) return <p className="mt-4">Starts in the semi-finals.</p>;
  return (
    <div className="mt-5">
      <div className={s.meta}>
        {phase.name}
        {!phase.published && ' · Preview'}
      </div>
      {games.map((g, i) => {
        if (games[i + 1]?.leg === 2) return null;
        const first = g.leg === 2 ? games[i - 1].result : undefined;
        const score = complete(g.result) ? aggregate(g.result, first) : null;
        return (
          <div key={i} className={s.tie}>
            {[g.home_participant_id, g.away_participant_id].map((id, j) => (
              <div key={id} data-winner={score?.winner === id}>
                <span>{names[id]}</span>
                <b>{score ? (j === 0 ? score.home : score.away) : '–'}</b>
              </div>
            ))}
            {g.leg === 2 && <small>Aggregate</small>}
            {g.result?.home_pens != null && (
              <small>
                {' '}
                · Pens {g.result.home_pens}–{g.result.away_pens}
              </small>
            )}
          </div>
        );
      })}
    </div>
  );
}

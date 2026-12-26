import Link from 'next/link';
import { conferenceOf, competition, complete, type Game, type Phase } from '@/lib/conference';
import { conferencePlayers, conferenceResults } from '@/lib/conference-data';
import { getCurrentPlayer } from '@/lib/player';
import { advanceConference, scoreConference } from '../app/actions/conference';
import { submitScore } from '../app/actions/fixtures';
import { ConferencePreview } from './ConferenceFormat';
import { Tables, Brackets } from './ConferenceTables';
import SubmitButton from './SubmitButton';
import s from './Conference.module.css';

type Props = {
  tournament: { id: string; slug: string; settings: unknown; status: string };
  view: 'standings' | 'bracket' | 'fixtures';
  error?: string;
  mine?: boolean;
};

export default async function ConferenceBoard({ tournament: t, view, error, mine }: Props) {
  const c = conferenceOf(t.settings)!;
  if (!c.published)
    return (
      <div className="max-w-md">
        {error && (
          <div className={s.error} role="alert">
            {error}
          </div>
        )}
        <h2 className="display-h2 mb-4">How it works.</h2>
        <ConferencePreview value={c} title="Tournament format" />
        <p className={s.note + ' mt-5'}>
          Once registration fills, the organiser seeds the players and publishes the four conferences.
        </p>
      </div>
    );
  const [roster, results, player] = await Promise.all([
    conferencePlayers(t.id),
    conferenceResults(t.id),
    getCurrentPlayer(),
  ]);
  const names = Object.fromEntries(roster.map((p) => [p.id, p.name]));
  const me = roster.find((p) => p.playerId === player?.id)?.id;
  const state = competition(c, c.published, results);
  if (view === 'standings') return <Tables state={state} names={names} c={c} />;
  if (view === 'bracket') return <Brackets state={state} names={names} c={c} />;
  const admin = player?.role === 'admin' || player?.role === 'super_admin';
  const mod = admin || player?.role === 'moderator';
  const active = t.status === 'in_progress';
  const last = state.phases.at(-1)!;
  const current = state.phases.filter((p) => p.published).at(-1);
  const done = state.champions.length > 0;
  const base = '/tournaments/' + t.slug;
  const own = (game: Game) => !!me && [game.home_participant_id, game.away_participant_id].includes(me);
  return (
    <>
      {error && (
        <div role="alert" className={s.error}>
          {error}
        </div>
      )}
      {done && (
        <div className="mb-6">
          <h2 className="display-h2">{active ? 'Final results' : 'Champions'}</h2>
          {state.champions.map((w) => (
            <div key={w.name} className={s.champion}>
              {w.name} · <b>{names[w.id]}</b>
            </div>
          ))}
        </div>
      )}
      {active && admin && (!last.published || done) && (
        <form className="mb-6" action={advanceConference}>
          <input type="hidden" name="slug" value={t.slug} />
          <input type="hidden" name="round" value={done ? 'finish' : last.round} />
          <p className={s.note + ' mb-3'}>
            {done
              ? 'Confirm all division winners to close the tournament.'
              : last.round === 1
                ? 'Retry creating the fixtures for your published draw.'
                : 'Review the standings and pairings below. Publishing locks the previous results.'}
          </p>
          <SubmitButton className={s.action}>
            {done
              ? 'Confirm champions'
              : `Publish ${last.name.toLowerCase()} · ${last.games.length} matches`}{' '}
            →
          </SubmitButton>
        </form>
      )}
      <div className="flex flex-wrap justify-between items-center mb-6 gap-3">
        <h2 className="display-h2">{mine ? 'My fixtures' : 'Fixtures'}</h2>
        {me && (
          <Link className="text-accent font-bold underline" href={mine ? base : base + '?mine=1'}>
            {mine ? 'Show all' : 'My fixtures'}
          </Link>
        )}
      </div>
      <details className={s.optional + ' mb-6'}>
        <summary>Format &amp; qualification</summary>
        <div className="max-w-md">
          <ConferencePreview value={c} title="Tournament format" />
        </div>
      </details>
      {state.phases
        .slice()
        .reverse()
        .map((phase) => {
          const games = phase.games.filter((g) => !mine || own(g));
          if (!games.length) return null;
          const days = Array.from(new Set(games.map((g) => g.matchday)));
          const next = games.find((g) => !complete(g.result))?.matchday ?? days[0];
          const editable = active && phase === current;
          return (
            <section key={phase.round} className="mb-7">
              <h3 className="font-black text-2xl">{phase.name}</h3>
              <p className={s.note + ' mb-4'}>
                {phase.published
                  ? `${games.filter((g) => complete(g.result)).length} / ${games.length} played`
                  : 'Preview · Awaiting publication'}
              </p>
              {days.map((day) => {
                const daily = games.filter((g) => g.matchday === day);
                return (
                  <details
                    key={day ?? 'knockout'}
                    className={s.schedule}
                    open={day === next || !day || mine || !!error}
                  >
                    <summary>
                      {day ? 'Matchday ' + day : 'Ties'} · {daily.length}{' '}
                      {daily.length === 1 ? 'match' : 'matches'}
                    </summary>
                    {daily.map((g, i) => {
                      const match = g.result;
                      const index = g.match_number_in_round - 1;
                      const secondLeg = g.leg === 2;
                      const followedByLeg = phase.games[index + 1]?.leg === 2;
                      const unlocked =
                        (!secondLeg || complete(phase.games[index - 1].result)) &&
                        (!followedByLeg || !complete(phase.games[index + 1].result));
                      const canReport =
                        editable && match && unlocked && (mod || (own(g) && day && !complete(match)));
                      return (
                        <div
                          key={index}
                          id={match ? 'game-' + match.id : undefined}
                          className={s.fixture}
                        >
                          {daily[i - 1]?.section !== g.section && (
                            <div className={s.meta}>{g.section}</div>
                          )}
                          <div className={s.pair}>
                            <span>{names[g.home_participant_id]}</span>
                            <strong>
                              {complete(match) ? match.home_score + ' – ' + match.away_score : 'vs'}
                            </strong>
                            <span>{names[g.away_participant_id]}</span>
                          </div>
                          <div className="text-center text-sm text-ink/70">
                            {(secondLeg || followedByLeg) && 'Leg ' + g.leg + ' · '}
                            {match?.home_pens != null &&
                              'Pens ' + match.home_pens + '–' + match.away_pens + ' · '}
                            {match?.status.replaceAll('_', ' ')}
                            {match &&
                              !day &&
                              own(g) &&
                              !mod &&
                              !complete(match) &&
                              ' · Moderator records knockout scores'}
                          </div>
                          {canReport && <Score slug={t.slug} phase={phase} game={g} mod={mod} />}
                        </div>
                      );
                    })}
                  </details>
                );
              })}
            </section>
          );
        })}
    </>
  );
}

function Score({ slug, phase, game: g, mod }: { slug: string; phase: Phase; game: Game; mod: boolean }) {
  const m = g.result!;
  const decider = g.leg > 0 && phase.games[g.match_number_in_round]?.leg !== 2;
  return (
    <details className="text-center mt-2">
      <summary className="cursor-pointer text-accent font-bold">
        {complete(m) ? 'Edit result' : 'Report score'}
      </summary>
      <form action={mod ? scoreConference : submitScore} className={s.score}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="match_id" value={m.id} />
        <div>
          {(['home', 'away'] as const).map((side) => (
            <label key={side}>
              {side}
              <input
                type="number"
                inputMode="numeric"
                name={side + '_score'}
                min="0"
                max="99"
                required
                defaultValue={m[`${side}_score`] ?? ''}
              />
            </label>
          ))}
        </div>
        {decider && (
          <>
            <p>Penalties only if {g.leg === 2 ? 'the aggregate' : 'the match'} is level</p>
            <div>
              {(['home', 'away'] as const).map((side) => (
                <label key={side}>
                  {side} pens
                  <input
                    type="number"
                    inputMode="numeric"
                    name={side + '_pens'}
                    min="0"
                    max="99"
                    defaultValue={m[`${side}_pens`] ?? ''}
                  />
                </label>
              ))}
            </div>
          </>
        )}
        <SubmitButton className={s.action}>{mod ? 'Save result' : 'Submit score'}</SubmitButton>
      </form>
    </details>
  );
}

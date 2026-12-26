'use client';
import { useState } from 'react';
import { competition, plan, type Draw, type ConferenceOptions, type Result } from '@/lib/conference';
import { Registration } from './Registration';
import ConferenceDraw from './ConferenceDraw';
import { Brackets, Tables } from './ConferenceTables';
import s from './Conference.module.css';

function simulate(options: ConferenceOptions, draw: Draw) {
  const results: Result[] = [];
  for (let i = 0; i < 6; i++) {
    const state = competition(options, draw, results);
    if (state.champions.length) return state;
    const phase = state.phases.at(-1)!;
    for (const g of phase.games) {
      const home = Math.floor(Math.random() * 5),
        away = Math.floor(Math.random() * 5);
      const first = g.leg === 2 ? results.at(-1) : null;
      const pens =
        g.leg > 0 &&
        phase.games[g.match_number_in_round]?.leg !== 2 &&
        home + (first?.away_score ?? 0) === away + (first?.home_score ?? 0);
      results.push({
        ...g,
        id: String(results.length),
        status: 'completed',
        home_score: home,
        away_score: away,
        home_pens: pens ? 5 : null,
        away_pens: pens ? 4 : null,
      });
    }
  }
  throw new Error('Simulation did not finish');
}

export default function ConferenceRehearsal({
  options,
  name,
  back,
  update,
  description,
  closes,
  starts,
}: {
  options: ConferenceOptions;
  name: string;
  back: () => void;
  update: (c: ConferenceOptions) => void;
  description: string;
  closes: string;
  starts: string;
}) {
  const [step, setStep] = useState<'entry' | 'new' | 'confirm' | 'joined' | 'pots'>('entry');
  const [account, setAccount] = useState('Returning player');
  const [state, setState] = useState<ReturnType<typeof competition>>();
  const { capacity } = plan(options);
  const players = Array.from({ length: capacity }, (_, i) => ({
    id: String(i + 1),
    name: 'Player ' + String(i + 1).padStart(2, '0'),
    points: ((i * 13 + 7) % 37) * 25,
  }));
  if (step === 'pots' && account !== '')
    players[capacity - 1] = {
      id: String(capacity),
      name: account,
      points: account === 'New player' ? 0 : 425,
    };
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]));
  const title = name || 'Conference Cup';
  function go(next: typeof step) {
    setStep(next);
    window.scrollTo(0, 0);
  }
  return (
    <main className={s.shell}>
      <button type="button" onClick={back} className={s.back}>
        ← Edit format
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className={s.meta}>Rehearsal · Sample players & results</div>
        {step !== 'pots' && step !== 'joined' && (
          <button
            type="button"
            className="underline font-bold text-accent"
            onClick={() => {
              setAccount('');
              go('pots');
            }}
          >
            Skip to pots →
          </button>
        )}
      </div>
      {step !== 'pots' ? (
        <Registration
          name={title}
          description={description}
          format={options}
          status={step === 'joined' ? 'Tournament full' : 'Registration open'}
          count={step === 'joined' ? capacity : capacity - 1}
          capacity={capacity}
          closes={closes}
          starts={starts}
        >
          {step === 'entry' && (
            <>
              <h2 className={s.heading}>Join the tournament.</h2>
              <p>
                Try either player journey. This rehearsal uses sample accounts and won’t save a
                registration.
              </p>
              <button
                type="button"
                className={s.action}
                onClick={() => {
                  setAccount('Returning player');
                  go('confirm');
                }}
              >
                Sign in to register →
              </button>
              <button
                type="button"
                className={s.secondary}
                onClick={() => {
                  setAccount('New player');
                  go('new');
                }}
              >
                Create an account →
              </button>
            </>
          )}
          {step === 'new' && (
            <>
              <h2 className={s.heading}>Set up your profile.</h2>
              <p>
                New players create an account, then enter their player name, platform and WhatsApp
                contact before returning here.
              </p>
              <button type="button" className={s.action} onClick={() => go('confirm')}>
                Use sample profile →
              </button>
            </>
          )}
          {step === 'confirm' && (
            <>
              <h2 className={s.heading}>Confirm your spot.</h2>
              <p>{account} · PlayStation 5</p>
              <button type="button" className={s.action} onClick={() => go('joined')}>
                Confirm registration →
              </button>
            </>
          )}
          {step === 'joined' && (
            <>
              <h2 className={s.heading}>You’re registered.</h2>
              <p>
                The sample roster is full. Continue as the organiser to assign pots and draw the
                conferences.
              </p>
              <button type="button" className={s.action} onClick={() => go('pots')}>
                Assign pots →
              </button>
            </>
          )}
          {step !== 'entry' && (
            <button type="button" className="underline" onClick={() => go('entry')}>
              Restart registration
            </button>
          )}
        </Registration>
      ) : (
        <>
          <h1 className="display-h2 mt-3">{title}</h1>
          {state ? (
            <>
              <Brackets state={state} c={options} names={names} />
              <Tables state={state} c={options} names={names} />
              <button
                type="button"
                onClick={() => {
                  setState(undefined);
                  window.scrollTo(0, 0);
                }}
                className={s.action}
              >
                Try another draw
              </button>
            </>
          ) : null}
          <div hidden={!!state}>
            <ConferenceDraw
              players={players}
              options={options}
              onMode={(potMode) => update({ ...options, potMode })}
              onPreview={(draw) => {
                setState(simulate(options, draw));
                window.scrollTo(0, 0);
              }}
            />
          </div>
        </>
      )}
    </main>
  );
}

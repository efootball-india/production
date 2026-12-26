'use client';

import { useState } from 'react';
import {
  conferences,
  drawGroups,
  plan,
  potSlots,
  type SeedPlayer,
  type ConferenceOptions,
  type Draw,
  type PotMode,
} from '@/lib/conference';
import { publishDraw, savePots } from '../app/actions/conference';
import { PotChoice } from './ConferenceFormat';
import SubmitButton from './SubmitButton';
import s from './Conference.module.css';

export default function ConferenceDraw({
  players,
  options,
  slug,
  draft,
  onPreview,
  onMode,
}: {
  players: SeedPlayer[];
  options: ConferenceOptions;
  slug?: string;
  draft?: (string | null)[];
  onPreview?: (draw: Draw) => void;
  onMode?: (mode: PotMode) => void;
}) {
  const { pots, capacity, first } = plan(options);
  const [mode, setMode] = useState(options.potMode);
  const auto = potSlots(players, capacity, 'auto');
  const [manual, setManual] = useState(() =>
    draft || options.potMode === 'manual' ? potSlots(players, capacity, 'manual', draft) : auto,
  );
  const [draw, setDraw] = useState<Draw | null>(null);
  const slots = mode === 'auto' ? auto : manual;
  const seeds = slots.flatMap((p) => (p ? [p.id] : []));
  const full = players.length === capacity && seeds.length === capacity;
  const potName = (i: number) => (i === 4 ? 'Wildcards' : 'Pot ' + (i + 1));
  const offset = (i: number) => pots.slice(0, i).reduce((n, x) => n + x, 0);
  function swap(index: number, to: number) {
    const next = [...manual];
    [next[index], next[to]] = [next[to], next[index]];
    setManual(next);
  }
  function shuffle() {
    setDraw(drawGroups(options, seeds));
    window.scrollTo(0, 0);
  }
  return (
    <section className="mt-6">
      <div className={s.controls + ' max-w-lg'}>
        <PotChoice
          mode={mode}
          change={(value) => {
            if (value === mode) return;
            setDraw(null);
            setMode(value);
            onMode?.(value);
          }}
        />
        {mode === 'manual' && !draw && (
          <button className={s.secondary} type="button" onClick={() => setManual(auto)}>
            Fill from season points
          </button>
        )}
      </div>
      {draw && (
        <p className={s.note + ' mt-4'}>
          Review all four conferences. Redraw to shuffle within the same pots.
        </p>
      )}
      {!draw && mode === 'manual' && (
        <p className={s.note + ' mt-4'}>Pick a new seed to swap places, including across pots.</p>
      )}
      <div className={s.columns}>
        {(draw ? draw.groups : pots).map((entry, i) => {
          const start = offset(i);
          const roster =
            typeof entry === 'number'
              ? slots.slice(start, start + entry)
              : entry
                  .map((id) => players.find((p) => p.id === id)!)
                  .sort((a, b) => seeds.indexOf(a.id) - seeds.indexOf(b.id));
          return (
            <div key={i}>
              <h3>{draw ? 'Conference ' + conferences[i] : potName(i)}</h3>
              {roster.map((p, j) =>
                !p ? (
                  <div className={s.seed + ' text-ink/70'} key={'empty-' + j}>
                    <b>#{start + j + 1}</b>Open
                  </div>
                ) : (
                  <div className={s.seed} key={p.id}>
                    {draw || mode === 'auto' ? (
                      <b>#{seeds.indexOf(p.id) + 1}</b>
                    ) : (
                      <select
                        aria-label={'Seed for ' + p.name}
                        value={start + j}
                        onChange={(e) => swap(start + j, Number(e.target.value))}
                      >
                        {pots.map((size, k) => (
                          <optgroup key={k} label={potName(k)}>
                            {Array.from({ length: size }, (_, l) => offset(k) + l).map((slot) => (
                              <option key={slot} value={slot}>
                                {slot + 1}
                                {start + j === slot ? '' : ' · ' + (slots[slot]?.name ?? 'Open')}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    )}
                    <span>
                      {p.name}
                      {!draw && (
                        <small className="block text-ink/70 font-normal tabular-nums">
                          {p.points} pts
                        </small>
                      )}
                    </span>
                  </div>
                ),
              )}
            </div>
          );
        })}
      </div>
      {!full && <p className={s.note}>The draw opens when all {capacity} places are filled.</p>}
      {draw && (
        <p className={s.note}>
          {onPreview
            ? 'Sample results only. No tournament will be created.'
            : 'Publishing closes registration, locks the seed order and creates ' + first + ' fixtures.'}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4 mt-4">
        {slug && !draw && (
          <form action={savePots}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="pot_mode" value={mode} />
            {slots.map((p, i) => (
              <input key={i} type="hidden" name="slot" value={p?.id ?? ''} />
            ))}
            <SubmitButton className={s.secondary}>Save pots</SubmitButton>
          </form>
        )}
        {draw && (
          <button
            type="button"
            className={s.secondary}
            onClick={() => {
              setDraw(null);
              window.scrollTo(0, 0);
            }}
          >
            Edit pots
          </button>
        )}
        {full && (
          <button className={draw ? s.secondary : s.action} type="button" onClick={shuffle}>
            {draw ? 'Redraw' : 'Preview draw →'}
          </button>
        )}
        {draw &&
          (onPreview ? (
            <button className={s.action} type="button" onClick={() => onPreview(draw)}>
              Simulate tournament →
            </button>
          ) : (
            <form action={publishDraw}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="pot_mode" value={mode} />
              <input type="hidden" name="draw" value={JSON.stringify(draw)} />
              <SubmitButton className={s.action}>Publish draw & fixtures →</SubmitButton>
            </form>
          ))}
      </div>
    </section>
  );
}

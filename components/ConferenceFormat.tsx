'use client';

import { useState } from 'react';
import { conferences, plan, type ConferenceOptions, type PotMode } from '@/lib/conference';
import s from './Conference.module.css';

function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className={s.choice}>
      <legend>{label}</legend>
      <div>
        {options.map(([key, text]) => (
          <button type="button" aria-pressed={value === key} key={key} onClick={() => onChange(key)}>
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function PotChoice({ mode, change }: { mode: PotMode; change: (value: PotMode) => void }) {
  return (
    <>
      <Choice
        label="Pot assignment"
        value={mode}
        onChange={change}
        options={[
          ['auto', 'Automatic'],
          ['manual', 'Manual'],
        ]}
      />
      <p>
        {mode === 'auto'
          ? 'Highest season consistency points first. Earlier registration breaks ties.'
          : 'Choose a pot and seed for each player. You can save the order before the roster fills.'}
      </p>
    </>
  );
}

export function ConferenceControls({
  value: c,
  onChange,
}: {
  value: ConferenceOptions;
  onChange: (c: ConferenceOptions) => void;
}) {
  const set =
    <K extends keyof ConferenceOptions>(key: K) =>
    (value: ConferenceOptions[K]) =>
      onChange({ ...c, [key]: value });
  const { size, capacity } = plan(c);
  return (
    <div className={s.controls}>
      <input type="hidden" name="conference" value={JSON.stringify(c)} />
      <input type="hidden" name="max_participants" value={capacity} />
      <Choice
        label="Players"
        value={capacity}
        options={[
          [36, '36 players'],
          [32, '32 players'],
        ]}
        onChange={(n) => {
          if (n !== capacity) set('draw')(n === 32 ? 'classic' : 'balanced');
        }}
      />
      {size === 9 && (
        <Choice
          label="Seed distribution"
          value={c.draw}
          options={[
            ['balanced', '4 equal pots'],
            ['wildcard', '4 pots + wildcards'],
          ]}
          onChange={set('draw')}
        />
      )}
      <p>
        Each conference draws two players from each of four pots.
        {size === 9 &&
          (c.draw === 'balanced'
            ? ' A different pot supplies the ninth player in each conference.'
            : ' Seeds 33–36 take the four remaining spots, one per conference.')}
      </p>
      <PotChoice mode={c.potMode} change={set('potMode')} />
      <Choice
        label="Conference fixtures"
        value={c.conferenceLegs}
        options={[
          [1, 'Play once'],
          [2, 'Home & away'],
        ]}
        onChange={set('conferenceLegs')}
      />
      <h2 className={s.heading}>Final stages</h2>
      <Choice
        label="Shield Cup"
        value={c.shield}
        options={[
          ['off', 'Off'],
          ['seventh', '7th only'],
          ['both', '7th & 8th'],
        ]}
        onChange={set('shield')}
      />
      <Choice
        label="Format for all divisions"
        value={c.finals}
        options={[
          ['knockout', 'Two-legged knockout'],
          ['league', 'League + knockout'],
        ]}
        onChange={set('finals')}
      />
      {c.finals === 'league' ? (
        <>
          <p>Each division starts a fresh table. Everyone plays once against each opponent.</p>
          <Choice
            label="League qualifiers"
            value={c.playoffs}
            options={[
              [4, 'Top 4 to semi-finals'],
              [2, 'Top 2 to final'],
            ]}
            onChange={set('playoffs')}
          />
        </>
      ) : (
        <p>Home and away through the semi-finals. Level aggregate scores go to penalties.</p>
      )}
      <Choice
        label="Final in each division"
        value={c.finalLegs}
        options={[
          [1, 'Single match'],
          [2, 'Two legs'],
        ]}
        onChange={set('finalLegs')}
      />
    </div>
  );
}

export function ConferencePreview({
  value: c,
  title = 'Format preview',
}: {
  value: ConferenceOptions;
  title?: string;
}) {
  const { size, capacity, pots, tiers, games, first, total, out } = plan(c);
  return (
    <section className={s.preview} aria-label={title} aria-live="polite">
      <header>
        <div className={s.meta}>{title}</div>
        <strong>{capacity} players</strong>
        <div>
          4 conferences of {size} · {games} games each
        </div>
        <div className={s.pitch} aria-hidden="true">
          {conferences.map((letter) => (
            <div key={letter}>
              <b>{letter}</b>
              <span>
                {Array.from({ length: size }, (_, j) => (
                  <i key={j} data-extra={j === 8} />
                ))}
              </span>
            </div>
          ))}
        </div>
        <div className={s.pots}>
          {pots.map((count, i) => (
            <div key={i}>
              {i === 4 ? 'Wild' : 'Pot ' + (i + 1)} <b>×{count}</b>
            </div>
          ))}
        </div>
      </header>
      <div className={s.routes}>
        <div className={s.meta}>
          Place per conference <span>Players</span>
        </div>
        {tiers.map((t) => (
          <div key={t.name}>
            <b>{t.places}</b>
            <strong>{t.name}</strong>
            <span>{t.size}</span>
          </div>
        ))}
        {out > 0 && (
          <div className={s.eliminated}>
            <b>{out === 4 ? size : size - out / 4 + 1 + '–' + size}</b>Eliminated<span>{out}</span>
          </div>
        )}
        <footer>
          <div>
            <span>Conference matches</span>
            <b>{first}</b>
          </div>
          <div>
            <span>Division matches</span>
            <b>{total - first}</b>
          </div>
          <div>
            <strong>Total matches</strong>
            <strong>{total}</strong>
          </div>
        </footer>
        <p>{c.potMode === 'auto' ? 'Pots by season points' : 'Pots assigned by organiser'}</p>
        <p>
          {c.finals === 'league'
            ? 'League, then top ' + c.playoffs + ' playoffs'
            : 'Two-legged knockouts'}{' '}
          · {c.finalLegs === 2 ? 'Two-legged finals' : 'Single finals'}
        </p>
      </div>
    </section>
  );
}

export function EditConference({ initial }: { initial: ConferenceOptions }) {
  const [value, setValue] = useState(initial);
  return (
    <div className={s.settings}>
      <ConferenceControls value={value} onChange={setValue} />
      <ConferencePreview value={value} />
    </div>
  );
}

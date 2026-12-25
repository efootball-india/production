'use client';

import { useEffect, useRef, useState } from 'react';
import { displayLabel, sections, typeName, type Edition, type Profile } from '@/lib/catalogue/profiles';
import CardArt from './CardArt';
import styles from './player.module.css';

const tabs = ['Attributes', 'Skills', 'Profile', 'Player model'];
const statLabels: Record<string, string> = {
  ballWinning: 'Tackling', gkClearing: 'GK Parrying', setPieceTaking: 'Set piece taking',
  dribbleHeight: 'Leg length-based height', chestMeasurement: 'Chest',
};

function Facts({ rows }: { rows: [string, string | number | undefined][] }) {
  return <dl className={styles.facts}>
    {rows.filter(([, value]) => value != null && value !== '' && value !== '-').map(([key, value]) =>
      <div key={key}><dt>{key}</dt><dd>{value}</dd></div>
    )}
  </dl>;
}

function Skills({ title, list }: { title: string; list: string[] }) {
  return <>
    <h3>{title}</h3>
    {list.length ? <ul className={styles.skills}>{list.map(skill => <li key={skill}>{skill}</li>)}</ul>
      : <p className={styles.empty}>None listed for this edition.</p>}
  </>;
}

function Attributes({ stats }: { stats: Profile['stats'] }) {
  return <div className={styles.sections}>
    {sections.map(([title, fields]) => (
      <section key={title}>
        <h3>{title}</h3>
        <dl>{fields.map(field => {
          const value = stats[field];
          return <div className={styles.stat} key={field}>
            <dt>{statLabels[field] || displayLabel(field)}</dt>
            <dd>
              <span aria-hidden><i style={{ width: Math.min(100, value) + '%' }} /></span>
              {value ?? '—'}
            </dd>
          </div>;
        })}</dl>
      </section>
    ))}
  </div>;
}

function Artwork({ name, id }: { name: string; id: string }) {
  const viewer = useRef<HTMLDialogElement>(null);
  return <>
    <button className={styles.artwork} aria-label={'Enlarge ' + name + ' card'} onClick={() => viewer.current?.showModal()}>
      <CardArt className={styles.cover} name={name} id={id} />
      <span aria-hidden>⤢</span>
    </button>
    <dialog ref={viewer} className={styles.viewer} aria-label={name + ' card artwork'}
      onClick={e => { if (e.target === viewer.current) viewer.current.close(); }}>
      <button onClick={() => viewer.current?.close()}>Close ×</button>
      <CardArt className={styles.enlarged} name={name} id={id} />
    </dialog>
  </>;
}

function Details({ edition, tab, name }: { edition: Edition; tab: string; name: string }) {
  const { profile: p, build, id, captured } = edition;
  const [max, setMax] = useState(false);
  if (!p) return <div className={styles.message}>
    <Artwork name={name} id={id} />
    <h3>Card {id}</h3>
    <p>This edition has a name only. Its stats haven’t been imported yet.</p>
  </div>;
  const alternate = build && (build.points || build.overall !== p.overallRating ||
    Object.keys(p.stats).some(key => p.stats[key] !== build.stats[key]));
  const activeBuild = alternate && max && tab === 'Attributes' ? build : null;
  const buildLabel = build?.points ? 'Max build' : 'Archived build';
  const teams = new Set([p.team, p.country, p.league].filter(v => v && v !== '-'));
  return <>
    <div className={styles.summary} aria-live="polite">
      <Artwork name={name} id={id} />
      <div className={styles.overall}>
        <strong>{activeBuild?.overall ?? p.overallRating}</strong>
        <span>{p.position}</span>
      </div>
      <div className={styles.identity}>
        <span>{typeName(p.playerType)} · {activeBuild ? buildLabel : 'Base rating'}</span>
        <h2>{p.playingStyle || p.position}</h2>
        <p>{Array.from(teams).join(' · ') || 'Team unavailable'}</p>
      </div>
    </div>
    <div className={styles.strip}>
      <span>#{id}</span>
      <span>Snapshot · {activeBuild?.captured ?? captured}</span>
    </div>
    {tab === 'Attributes' && <>
      {alternate && <div className={styles.toggle} role="group" aria-label="Stat level">
        <button aria-pressed={!max} onClick={() => setMax(false)}>Base</button>
        <button aria-pressed={max} onClick={() => setMax(true)}>{buildLabel}</button>
      </div>}
      {activeBuild && <div className={styles.build}>
        <strong>Archive · {activeBuild.points} progression points</strong>
        <p>{Object.entries(activeBuild.allocation).filter(([, v]) => v > 0)
          .map(([key, v]) => displayLabel(key) + ' +' + v).join(' · ')}</p>
        {activeBuild.boosters && <p>Boosters · {activeBuild.boosters}</p>}
      </div>}
      <Attributes stats={activeBuild?.stats ?? p.stats} />
    </>}
    {tab === 'Skills' && <>
      <Skills title="Player skills" list={p.skills} />
      <Skills title="AI playing styles" list={p.comSkills} />
    </>}
    {tab === 'Profile' && <>
      <h3>Player information</h3>
      <Facts rows={[
        ['Age', p.age], ['Height', p.height + ' cm'], ['Weight', p.weight + ' kg'],
        ['Preferred foot', p.preferredFoot], ['Weak foot usage', p.weakFootUsage],
        ['Weak foot accuracy', p.weakFootAccuracy], ['Form', p.form],
        ['Condition at capture', p.condition], ['Injury resistance', p.injuryResistance],
        ['Level cap', p.levelCap || undefined], ['Defensive style', p.playingStyleDefensive],
        ['Boosters', build?.boosters], ['Progression points', build?.points],
      ]} />
      <h3>Positions</h3>
      <Facts rows={[
        ['Primary', p.position],
        ['Full familiarity', p.additionalPositions?.filter(item => item.familiarity === 2).map(item => item.position).join(', ')],
        ['Partial familiarity', p.additionalPositions?.filter(item => item.familiarity === 1).map(item => item.position).join(', ')],
      ]} />
    </>}
    {tab === 'Player model' && <><h3>Model & physics</h3>
      {p.playerModel ? <Facts rows={Object.entries(p.playerModel).map(([key, value]) =>
        [statLabels[key] || displayLabel(key), value])} /> : <p>Model measurements unavailable.</p>}
    </>}
  </>;
}

function description({ profile, id }: Edition) {
  return profile ? [profile.overallRating, profile.position, typeName(profile.playerType),
    profile.team !== '-' && profile.team, '· ' + id.slice(-6)].filter(Boolean).join(' ') : 'Stats pending · ' + id;
}

export default function PlayerView({ name, onClose }: { name: string; onClose: () => void }) {
  const [cards, setCards] = useState<Edition[]>([]);
  const [selected, select] = useState(0);
  const [tab, setTab] = useState(tabs[0]);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const current = cards[selected];

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: 'start' });
  }, []);

  useEffect(() => {
    const row = strip.current;
    const item = row?.children[selected] as HTMLElement | undefined;
    if (row && item && row.scrollWidth > row.clientWidth) {
      // Keep the active thumbnail in view when using the mobile select.
      const left = item.getBoundingClientRect().left - row.getBoundingClientRect().left;
      if (left < 0 || left + item.offsetWidth > row.clientWidth) {
        row.scrollLeft += left - (row.clientWidth - item.offsetWidth) / 2;
      }
    }
  }, [selected]);

  useEffect(() => {
    const abort = new AbortController();
    setError(false);
    fetch('/database/cards?name=' + encodeURIComponent(name), { signal: abort.signal })
      .then(response => {
        if (!response.ok) throw new Error('Edition lookup failed');
        return response.json();
      })
      .then((data: Edition[]) => {
        if (!abort.signal.aborted) setCards(data);
      })
      .catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => abort.abort();
  }, [name, attempt]);

  return <article ref={panel} tabIndex={-1} className={styles.panel} aria-label={name}>
    <button className={styles.back} onClick={onClose}>← Back to results</button>
    <header className={styles.heading}>
      <h2>{name}</h2>
      {cards.length > 0 && <span>{cards.length} {cards.length === 1 ? 'edition' : 'editions'}</span>}
    </header>
    {error ? <p role="alert">Couldn’t load these cards. <button onClick={() => retry(attempt + 1)}>Try again</button></p>
    : !current ? <p role="status">Loading editions…</p>
    : <div className={styles.layout}>
      <div className={styles.editions}>
        <div className={styles.picker}>
          <select value={selected} aria-label="Card edition" onChange={e => select(Number(e.target.value))}>
            {cards.map((edition, i) => <option value={i} key={edition.id}>{description(edition)}</option>)}
          </select>
        </div>
        <div ref={strip} className={styles.list} role="group" aria-label="Card editions">
          {cards.map((edition, i) => {
            const p = edition.profile;
            return <button key={edition.id} aria-pressed={selected === i} onClick={() => select(i)}>
              <CardArt small id={edition.id} name={name} className={styles.thumb} />
              <strong>{p?.overallRating ?? '—'}</strong>
              <span><b>{p ? p.position + ' · ' + typeName(p.playerType) : 'Stats pending'}</b>
                <small>{p?.team && p.team !== '-' ? p.team : p?.playingStyle || 'Edition'} · {edition.id.slice(-6)}</small>
              </span>
            </button>;
          })}
        </div>
      </div>
      <section className={styles.detail}>
        <div className={styles.tabs} role="group" aria-label="Card details">
          {tabs.map(t => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}
        </div>
        <Details name={name} key={current.id} edition={current} tab={tab} />
      </section>
    </div>}
  </article>;
}

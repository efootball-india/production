'use client';

import { useMemo, useRef, useState } from 'react';
import { indexNames, searchNames, type NameGroup } from '@/lib/catalogue/search';
import CardArt from './CardArt';
import PlayerView from './PlayerView';
import styles from './directory.module.css';

const format = (n: number) => n.toLocaleString('en-IN');
const pageSize = 24;

export default function Directory({ entries }: { entries: NameGroup[] }) {
  const [selected, setSelected] = useState<NameGroup | null>(null);
  const previous = useRef<{ name: string; y: number } | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [letter, setLetter] = useState('');
  const [alphabetical, setAlphabetical] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const input = useRef<HTMLInputElement>(null);
  const index = useMemo(() => indexNames(entries), [entries]);
  const cards = useMemo(() => entries.reduce((n, entry) => n + entry.count, 0), [entries]);
  const initials = useMemo(() => new Set(index.map(entry => entry.key[0])), [index]);
  const matches = useMemo(() => searchNames(index, query, letter, alphabetical),
    [index, query, letter, alphabetical]);

  function closePlayer() {
    setSelected(null);
    requestAnimationFrame(() => {
      if (!previous.current) return;
      const { name, y } = previous.current;
      const buttons = results.current?.querySelectorAll('button') ?? [];
      Array.from(buttons).find(btn => btn.value === name)?.focus({ preventScroll: true });
      window.scrollTo(0, y);
    });
  }

  function search(value: string) {
    setSelected(null);
    setLimit(pageSize);
    setQuery(value);
    setLetter('');
  }

  function reset() {
    search('');
    input.current?.focus();
  }

  return (
    <main className={styles.page}>
      <div className={styles.intro}>
        <div>
          <p className={styles.label}>eFootball · Card index</p>
          <h1>Player database<span>.</span></h1>
          <p className={styles.meta}>
            {format(entries.length)} names · {format(cards)} cards · Partial eFHUB snapshot
          </p>
        </div>
        <svg className={styles.pitch} viewBox="0 0 176 112" aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="1" y="1" width="174" height="110" />
          <path d="M88 1v110M1 24h29v64H1m0-47h11v30H1m174-47h-29v64h29m0-47h-11v30h11" />
          <circle cx="88" cy="56" r="18" />
          <path d="M63 84Q98 104 118 72T157 56" strokeDasharray="4 4" />
          <path d="m148 52 10 5-1-11" />
          <g fill="currentColor">
            <circle cx="63" cy="84" r="4" /><circle cx="112" cy="29" r="4" /><circle cx="50" cy="42" r="4" />
          </g>
        </svg>
      </div>
      {entries.length === 0 ? <p>No card names have been imported yet.</p> : <>
        <div role="search" className={styles.search}>
          <svg width="26" height="26" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden>
            <circle cx="10" cy="10" r="7" /><path d="m15 15 7 7" />
          </svg>
          <input type="search" maxLength={120} placeholder="Search by player name" aria-label="Search by player name"
            value={query} ref={input} autoComplete="off" spellCheck={false}
            onChange={e => search(e.target.value)} />
          {query && <button type="button" onClick={reset}>Clear</button>}
        </div>
        <div className={styles.letters} role="group" aria-label="First letter of display name">
          {['', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(char => (
            <button key={char} type="button" aria-pressed={!query && char === letter}
              disabled={!!char && !initials.has(char.toLowerCase())}
              onClick={() => { search(''); setLetter(char); }}>
              {char || 'All'}
            </button>
          ))}
        </div>
        {selected ? <PlayerView key={selected.name} name={selected.name} onClose={closePlayer} /> : <>
        <div className={styles.toolbar}>
          <p className={styles.label} role="status" aria-live="polite">
            {format(matches.length)} {matches.length === 1 ? 'name' : 'names'}
          </p>
          <select aria-label="Sort results" value={alphabetical ? 'name' : 'count'}
            onChange={e => { setAlphabetical(e.target.value === 'name'); setLimit(pageSize); }}>
            <option value="count">Most cards</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        <div ref={results} className={styles.results} key={query + ':' + letter + ':' + alphabetical}>
          {matches.slice(0, limit).map(entry => (
            <button key={entry.name} value={entry.name} className={styles.entry}
              onClick={() => {
                previous.current = { name: entry.name, y: window.scrollY };
                setSelected(entry);
              }}>
              <CardArt key={entry.cover} id={entry.cover} name={entry.name} small className={styles.thumbnail} />
              <span>{entry.name}</span>
              <small>{entry.count} {entry.count === 1 ? 'card' : 'cards'}</small>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                <path d="M2 9h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </button>
          ))}
        </div>
        {!matches.length && <div className={styles.empty}>
          <h2>No matching names in this snapshot.</h2>
          <p>Try a shorter name or a different spelling.</p>
          <button onClick={reset}>Show all names</button>
        </div>}
        {matches.length > limit &&
          <button className={styles.more} onClick={() => setLimit(count => count + pageSize)}>
            Show {Math.min(matches.length - limit, pageSize)} more
          </button>}
        </>}
      </>}
      <footer className={styles.sources}>
        Special editions from <a href="https://efhub.com/">eFHUB</a> and the{' '}
        <a href="https://github.com/shadiqurit/ef">profile</a> and{' '}
        <a href="https://github.com/jbernasconif/efootball-meta-lab">build</a> archives.
        Stats reflect each card’s snapshot date. Artwork is served by efimg.com.
      </footer>
    </main>
  );
}

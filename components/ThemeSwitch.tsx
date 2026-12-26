'use client';

import { useEffect, useState } from 'react';

const key = 'eftbl-theme';

export default function ThemeSwitch() {
  const [dark, setDark] = useState(false);

  function apply(next: boolean) {
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    setDark(next);
  }

  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    function sync() {
      let saved;
      try {
        saved = localStorage.getItem(key);
      } catch {
        // A private browser may block storage. Keep the in-page selection.
        setDark(document.documentElement.dataset.theme === 'dark');
        return;
      }
      apply(saved === 'dark' || (saved !== 'light' && system.matches));
    }

    sync();
    system.addEventListener('change', sync);
    window.addEventListener('storage', sync);
    window.addEventListener('pageshow', sync);
    return () => {
      system.removeEventListener('change', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener('pageshow', sync);
    };
  }, []);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = getComputedStyle(document.documentElement).backgroundColor;
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [dark]);

  function toggle() {
    const next = document.documentElement.dataset.theme !== 'dark';
    apply(next);
    try {
      localStorage.setItem(key, next ? 'dark' : 'light');
    } catch {
      // The switch still works without persistent storage.
    }
  }

  return (
    <button
      className="theme-switch"
      type="button"
      role="switch"
      aria-label="Dark mode"
      aria-checked={dark}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggle}
    >
      <span aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
        </svg>
        <svg viewBox="0 0 24 24">
          <path d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z" />
        </svg>
      </span>
    </button>
  );
}

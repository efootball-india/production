'use client';
import Link from 'next/link';
import { useState } from 'react';
import { registrationPath } from '@/lib/registration';

export default function RegistrationLink({ slug }: { slug: string }) {
  const [state, setState] = useState<'ready' | 'copied' | 'fallback'>('ready');
  const path = registrationPath(slug);
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setState('copied');
    } catch {
      setState('fallback');
    }
  }
  return (
    <div className="my-4 flex flex-wrap items-center gap-3">
      <Link className="font-bold text-accent underline" href={path}>
        Registration page ↗
      </Link>
      <button type="button" className="label-strong border-ink-strong px-3 py-2" onClick={copy}>
        {state === 'copied' ? 'Link copied ✓' : 'Copy registration link'}
      </button>
      {state === 'fallback' && (
        <input
          className="auth-input"
          aria-label="Registration link"
          readOnly
          onFocus={(e) => e.target.select()}
          value={new URL(path, window.location.origin).href}
        />
      )}
    </div>
  );
}

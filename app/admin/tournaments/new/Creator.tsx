'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createTournament } from '../../../actions/tournaments';
import { ConferenceControls, ConferencePreview } from '../../../../components/ConferenceFormat';
import ConferenceRehearsal from '../../../../components/ConferenceRehearsal';
import SubmitButton from '../../../../components/SubmitButton';
import { conferenceDate } from '@/lib/registration';
import { defaults, plan } from '@/lib/conference';
import s from '../../../../components/Conference.module.css';

export default function Creator({ error, previewOnly }: { error?: string; previewOnly?: boolean }) {
  const [format, setFormat] = useState('conference');
  const [options, setOptions] = useState(defaults);
  const [name, setName] = useState('');
  const conference = format === 'conference';
  const [rehearsal, setRehearsal] = useState<{
    description: string;
    closes: string;
    starts: string;
  } | null>(null);
  return (
    <>
      {rehearsal && (
        <ConferenceRehearsal
          {...rehearsal}
          options={options}
          name={name}
          update={setOptions}
          back={() => {
            setRehearsal(null);
            window.scrollTo(0, 0);
          }}
        />
      )}
      <main hidden={!!rehearsal} className={s.shell}>
        <Link className={s.back} href="/tournaments">
          ← Tournaments
        </Link>
        <h1 className="display-h1">
          New <em className="display-italic-accent">tournament.</em>
        </h1>
        {error && (
          <p role="alert" className={s.error}>
            {error}
          </p>
        )}
        {previewOnly && (
          <p className="mt-4 font-bold text-accent">
            Local preview · Rehearse registration, pots and the draw with sample accounts.
          </p>
        )}
        <form
          action={previewOnly ? undefined : createTournament}
          onSubmit={previewOnly ? (e) => e.preventDefault() : undefined}
          className={s.editor}
        >
          <div className={s.controls}>
            <label>
              Tournament name
              <input
                required
                minLength={3}
                maxLength={80}
                name="name"
                placeholder="eFTBL Conference Cup"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Format
              <select name="format" value={format} onChange={(e) => setFormat(e.target.value)}>
                <option value="conference">Conferences → Divisions</option>
                <option value="groups_knockout">Groups + Knockout (FIFA WC)</option>
                <option value="single_elimination">Single elimination</option>
                <option value="round_robin">Round robin</option>
              </select>
            </label>
            {conference ? (
              <>
                <h2 className={s.heading}>Conference draw</h2>
                <ConferenceControls value={options} onChange={setOptions} />
              </>
            ) : (
              <label>
                Max players
                <input name="max_participants" type="number" defaultValue={48} min={2} max={256} />
              </label>
            )}
            <details className={s.optional}>
              <summary>Dates, description &amp; URL</summary>
              <div className={s.controls}>
                <label>
                  Registration closes{conference && ' (IST)'}
                  <input type="datetime-local" name="registration_closes_at" />
                </label>
                <label>
                  Tournament starts{conference && ' (IST)'}
                  <input type="datetime-local" name="starts_at" />
                </label>
                <label>
                  Description
                  <textarea rows={3} name="description" maxLength={500} />
                </label>
                <label>
                  URL slug
                  <input
                    name="slug"
                    maxLength={64}
                    placeholder={
                      name
                        .trim()
                        .toLowerCase()
                        .replace(/[^\w]+/g, '-') || 'Generated from name'
                    }
                  />
                </label>
              </div>
            </details>
            <div className="grid gap-3">
              {conference && (
                <button
                  className={s.secondary}
                  onClick={(e) => {
                    const form = new FormData(e.currentTarget.form!);
                    setRehearsal({
                      description: String(form.get('description') || ''),
                      closes: conferenceDate(String(form.get('registration_closes_at') || '')),
                      starts: conferenceDate(String(form.get('starts_at') || '')),
                    });
                    window.scrollTo(0, 0);
                  }}
                  type="button"
                >
                  Rehearse registration & draw →
                </button>
              )}
              {!previewOnly && (
                <>
                  <p>
                    Creating the tournament opens registration.
                    {conference ? ' Set seeds and review the draw once the roster is full.' : ''}
                  </p>
                  <SubmitButton className={s.action} loadingChildren="Creating…">
                    Create tournament →
                  </SubmitButton>
                </>
              )}
            </div>
          </div>
          {conference && (
            <aside className={s.sticky} id="preview">
              <ConferencePreview value={options} />
            </aside>
          )}
          {conference && (
            <a className={s.mobile} href="#preview">
              {plan(options).total} matches · View format ↓
            </a>
          )}
        </form>
      </main>
    </>
  );
}

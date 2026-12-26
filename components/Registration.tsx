import type { ReactNode } from 'react';
import type { ConferenceOptions } from '@/lib/conference';
import { ConferencePreview } from './ConferenceFormat';
import s from './Conference.module.css';

export function Registration({
  name,
  description,
  format,
  count,
  capacity,
  status,
  closes,
  starts,
  children,
}: {
  name: string;
  description?: string | null;
  format: ConferenceOptions | null;
  count: number;
  capacity: number | null;
  status: string;
  closes?: string | null;
  starts?: string | null;
  children: ReactNode;
}) {
  function date(value: string) {
    return (
      new Date(value).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata',
      }) + ' IST'
    );
  }
  return (
    <>
      <div className={s.meta}>{status}</div>
      <h1 className="display-h1 mt-3">{name}</h1>
      <div className={s.editor}>
        <div className={s.entry}>
          {description && <p className="whitespace-pre-line">{description}</p>}
          <div>
            <div className="flex gap-2 justify-between flex-wrap mb-2">
              <b>
                {count}
                {capacity ? ' / ' + capacity : ''} registered
              </b>
              {capacity && count < capacity && status === 'Registration open' && (
                <strong className="text-accent">
                  {capacity - count} {capacity - count === 1 ? 'spot' : 'spots'} left
                </strong>
              )}
            </div>
            {capacity && <progress aria-label="Registered players" max={capacity} value={count} />}
          </div>
          {(closes || starts) && (
            <dl>
              {closes && (
                <div>
                  <dt>Registration closes</dt>
                  <dd>{date(closes)}</dd>
                </div>
              )}
              {starts && (
                <div>
                  <dt>Kickoff</dt>
                  <dd>{date(starts)}</dd>
                </div>
              )}
            </dl>
          )}
          {children}
        </div>
        {format && <ConferencePreview value={format} title="Tournament format" />}
      </div>
    </>
  );
}

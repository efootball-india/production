import { getCurrentPlayer } from '@/lib/player';
import MatchScanner from '../../components/scan/MatchScanner';
import Lab from './Lab';
import s from './lab.module.css';

export const metadata = {
  title: 'Match lab · 50 simulated matches',
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: { sync?: string; view?: string; match?: string };
}) {
  const sync = searchParams.sync === '1';
  const player = sync ? await getCurrentPlayer() : null;
  const number = Number(searchParams.match);
  return (
    <main className={s.lab}>
      <header className={s.heading}>
        <div>
          <span>1v1 · 50 simulated matches</span>
          <h1>
            Match lab<span>.</span>
          </h1>
        </div>
        <a href={sync ? '/scan-test' : '/scan-test?sync=1'}>
          {sync ? '← Sample screens' : 'Test account sync →'}
        </a>
      </header>
      {sync ? (
        player ? (
          <MatchScanner
            key={player.id}
            playerId={player.id}
            initialInsights={searchParams.view === 'insights'}
            testing
          />
        ) : (
          <section className={s.gate}>
            <h2>Try the same history on two devices.</h2>
            <p>
              Sign in, then come back to this page to load 50 sample matches or save a test photo.
              Your real scans and rankings stay separate.
            </p>
            <a href="/signin" target="_blank" rel="noreferrer">
              Sign in ↗
            </a>{' '}
            <a href="/scan-test?sync=1">I’m signed in · Refresh</a>
          </section>
        )
      ) : (
        <Lab
          start={Number.isInteger(number) && number >= 1 && number <= 50 ? number - 1 : 0}
          insights={searchParams.view === 'insights'}
        />
      )}
    </main>
  );
}

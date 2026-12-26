import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getTournamentBySlug } from '@/lib/tournaments';
import { getCurrentPlayer, isProfileComplete, PLATFORM_LABELS } from '@/lib/player';
import { createClient } from '@/lib/supabase/server';
import { registrationStatus, withRegistration } from '@/lib/registration';
import { conferenceOf } from '@/lib/conference';
import { Registration } from '../../../components/Registration';
import SubmitButton from '../../../components/SubmitButton';
import { registerForTournament, withdrawFromTournament } from '../../actions/tournaments';
import s from '../../../components/Conference.module.css';

export default async function RegistrationPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { error?: string; withdrawn?: string };
}) {
  const result = await getTournamentBySlug(params.slug);
  if (!result) notFound();
  const { tournament: t, participants } = result;
  const player = await getCurrentPlayer();
  const registered = participants.filter((p) => p.status === 'registered');
  const joined = !!player && registered.some((p) => p.player_id === player.id);
  const status = registrationStatus(t, registered.length);
  const open = status === 'Registration open';
  if (open && !player) {
    const {
      data: { user },
    } = await createClient().auth.getUser();
    if (user) redirect(withRegistration('/onboarding', t.slug));
  }
  const url = '/tournaments/' + t.slug;
  return (
    <main className={s.shell}>
      <Link href={url} className={s.back}>
        ← Tournament overview
      </Link>
      <Registration
        name={t.name}
        description={t.description}
        format={conferenceOf(t.settings)}
        count={registered.length}
        capacity={t.max_participants}
        status={status}
        closes={t.registration_closes_at}
        starts={t.starts_at}
      >
        {searchParams.error && (
          <div role="alert" className={s.error}>
            {searchParams.error}
          </div>
        )}
        {searchParams.withdrawn && !joined && (
          <p role="status">You’ve withdrawn from this tournament.</p>
        )}
        {joined && player ? (
          <>
            <h2 className={s.heading}>You’re registered.</h2>
            <p>@{player.username} is on the roster.</p>
            <Link className={s.action} href={url}>
              View tournament →
            </Link>
            {t.status === 'registration_open' && t.slug !== 'eftbl-world-cup' && (
              <details className={s.optional}>
                <summary>Withdraw from tournament</summary>
                <form action={withdrawFromTournament}>
                  <input type="hidden" name="slug" value={t.slug} />
                  <p>Withdrawing releases your spot to another player.</p>
                  <SubmitButton className={s.secondary + ' my-4'}>Confirm withdrawal</SubmitButton>
                </form>
              </details>
            )}
          </>
        ) : !open ? (
          <>
            <h2 className={s.heading}>{status}</h2>
            <Link href={url} className={s.secondary}>
              View tournament →
            </Link>
          </>
        ) : !player ? (
          <>
            <h2 className={s.heading}>Join the tournament.</h2>
            <p>Use your eFTBL account to confirm your spot. New players can create one here.</p>
            <Link className={s.action} href={withRegistration('/signin', t.slug)}>
              Sign in to register →
            </Link>
            <Link className={s.secondary} href={withRegistration('/signup', t.slug)}>
              Create an account →
            </Link>
          </>
        ) : !isProfileComplete(player) ? (
          <>
            <h2 className={s.heading}>Finish your profile.</h2>
            <p>Set your platform and WhatsApp contact so the organiser can coordinate your matches.</p>
            <Link className={s.action} href={withRegistration('/profile/edit', t.slug)}>
              Complete profile →
            </Link>
          </>
        ) : (
          <>
            <h2 className={s.heading}>Confirm your spot.</h2>
            <p>
              <b>@{player.username}</b> · {player.platform && PLATFORM_LABELS[player.platform]}
            </p>
            <form action={registerForTournament}>
              <input type="hidden" name="slug" value={t.slug} />
              <SubmitButton className={s.action + ' w-full'} loadingChildren="Registering…">
                Confirm registration →
              </SubmitButton>
            </form>
            <Link
              className="underline text-accent font-bold"
              href={withRegistration('/profile/edit', t.slug)}
            >
              Edit player details
            </Link>
          </>
        )}
      </Registration>
    </main>
  );
}

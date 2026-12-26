import RegistrationLink from '../../../components/RegistrationLink';
import { registrationPath } from '@/lib/registration';
import { conferenceOf } from '@/lib/conference';
// PASS-46-TOURNAMENT-LAYOUT (Goal of the Tournament banner, anchor tag fixed)
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTournamentBySlug, isCurrentUserRegistered, tournamentFormat, STATUS_LABELS } from '@/lib/tournaments';
import { getCurrentPlayer, isProfileComplete } from '@/lib/player';
import { getDrawState } from '@/lib/draw';
import { fixturesExist } from '@/lib/fixtures';
import TournamentTabs from '../../../components/TournamentTabs';

type EyebrowTone = 'live' | 'ok' | 'subtle' | 'warn';

const GOTT_DRIVE_URL = 'https://drive.google.com/drive/folders/17Px3mJsPY31vTzSMNwWjc7RCoxhVj8mj';
const GOTT_ENABLED_SLUGS = ['eftbl-world-cup'];

function getEyebrow(status: string): { text: string; tone: EyebrowTone } {
  switch (status) {
    case 'in_progress':         return { text: 'LIVE NOW', tone: 'live' };
    case 'registration_open':   return { text: 'REGISTRATION OPEN', tone: 'ok' };
    case 'registration_closed': return { text: 'REGISTRATION CLOSED', tone: 'subtle' };
    case 'completed':           return { text: 'FINAL · CHAMPION CROWNED', tone: 'ok' };
    case 'cancelled':           return { text: 'CANCELLED', tone: 'warn' };
    default:                    return { text: (status ?? 'DRAFT').toUpperCase().replace(/_/g, ' '), tone: 'subtle' };
  }
}

function getDateMeta(status: string, startsAt?: string | null) {
  if (!startsAt) return null;
  const formatted = new Date(startsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (status === 'in_progress' || status === 'completed') {
    return { label: 'Started', value: formatted };
  }
  return { label: 'Starts', value: formatted };
}

export default async function TournamentLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { slug: string };
}) {
  const result = await getTournamentBySlug(params.slug);
  if (!result) notFound();
  const { tournament, participants } = result;

  const player = await getCurrentPlayer();
  const isRegistered = player ? await isCurrentUserRegistered(tournament.id) : false;
  const profileOk = player ? isProfileComplete(player) : false;
  const isAdmin = player?.role === 'admin' || player?.role === 'super_admin';
  const isMod = isAdmin || player?.role === 'moderator';
  const conference = conferenceOf(tournament.settings);
  const drawState = await getDrawState(tournament.id);
  const hasFixtures = await fixturesExist(tournament.id);

  const registeredCount = participants.filter((p: any) => p.status === 'registered').length;
  const capacityFull = tournament.max_participants ? registeredCount >= tournament.max_participants : false;
  const regOpen = tournament.status === 'registration_open' &&
    (!tournament.registration_closes_at || new Date(tournament.registration_closes_at) > new Date());

  const formatLabel = tournamentFormat(tournament);
  const eyebrow = getEyebrow(tournament.status);
  const dateMeta = getDateMeta(tournament.status, tournament.starts_at);
  const capacityValue = `${registeredCount}${tournament.max_participants ? ` / ${tournament.max_participants}` : ''}`;

  const bannerUrl: string | null = (tournament as any).banner_image_url ?? null;
  const rulesText: string | null = (tournament as any).rules ?? null;
  const hasRules = !!(rulesText && rulesText.trim().length > 0);

  const showGoalBanner =
    GOTT_DRIVE_URL !== null &&
    GOTT_ENABLED_SLUGS.includes(tournament.slug) &&
    (tournament.status === 'in_progress' || tournament.status === 'registration_closed');

  const eyebrowToneClass =
    eyebrow.tone === 'live'   ? 'text-status-live'
    : eyebrow.tone === 'ok'   ? 'text-status-ok'
    : eyebrow.tone === 'warn' ? 'text-status-warn'
    : 'text-subtle';

  const goalBannerLink = GOTT_DRIVE_URL;

  return (
    <main className="max-w-[920px] mx-auto px-5 md:px-8 pt-6 md:pt-10 pb-24">

      <Link
        href="/tournaments"
        className="label hover:text-default transition-colors inline-block mb-5"
      >
        ← All tournaments
      </Link>

      <div className="border border-ink-strong overflow-hidden mb-7 md:mb-8">
        <div className="relative w-full h-[120px] md:h-[220px] bg-card-2">
          {bannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={bannerUrl}
              alt={tournament.name}
              className="w-full h-full object-cover block"
            />
          ) : (
            <BannerFallback />
          )}
        </div>
      </div>

      <header className="mb-7 md:mb-8">
        <div className={`label-strong mb-2 md:mb-3 flex items-center gap-2 ${eyebrowToneClass}`}>
          {eyebrow.tone === 'live' && (
            <span className="stripe-live-dot" aria-hidden="true" />
          )}
          {eyebrow.tone === 'ok' && (
            <span
              aria-hidden="true"
              className="inline-block w-[6px] h-[6px] rounded-full bg-accent"
            />
          )}
          <span>{eyebrow.text}</span>
        </div>

        <h1 className="display-h1 mb-5 md:mb-6">{tournament.name}.</h1>

        <div className="hairline-strong-t pt-4 grid grid-cols-3 gap-3 md:gap-6 mb-5 md:mb-6">
          <div className="min-w-0">
            <div className="label mb-1">Format</div>
            <div className="font-sans font-bold text-xs md:text-base text-default truncate">
              {formatLabel}
            </div>
          </div>
          <div className="min-w-0">
            <div className="label mb-1">Capacity</div>
            <div className="font-sans font-bold text-xs md:text-base text-default tabular-nums truncate">
              {capacityValue}
            </div>
          </div>
          {dateMeta ? (
            <div className="min-w-0">
              <div className="label mb-1">{dateMeta.label}</div>
              <div className="font-sans font-bold text-xs md:text-base text-default truncate">
                {dateMeta.value}
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              <div className="label mb-1">Status</div>
              <div className="font-sans font-bold text-xs md:text-base text-default truncate">
                {STATUS_LABELS[tournament.status as keyof typeof STATUS_LABELS] ?? tournament.status}
              </div>
            </div>
          )}
        </div>

        {(tournament as any).prize_pool && (
          <div className="mb-5 md:mb-6 inline-flex items-center gap-2 px-3 py-2 border border-accent bg-accent/10">
            <span className="font-mono text-[10px] font-bold tracking-[0.18em] uppercase text-accent">★ PRIZE POOL</span>
            <span className="font-sans font-black text-base text-default">{(tournament as any).prize_pool}</span>
          </div>
        )}

       {showGoalBanner && (
          <Link
            href={goalBannerLink}
            target="_blank"
            rel="noopener noreferrer"
            className="block mb-5 md:mb-6 max-w-xl no-underline"
            style={{
              background: 'hsl(var(--accent))',
              border: '1px solid hsl(var(--accent))',
              boxShadow: '4px 4px 0 hsl(var(--ink))',
              padding: '18px',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-mono), ui-monospace, monospace',
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.20em',
                textTransform: 'uppercase',
                color: 'hsl(var(--accent-foreground) / 0.85)',
                marginBottom: '8px',
              }}
            >
              ⚽ GOAL OF THE TOURNAMENT
            </div>
            <div
              style={{
                fontFamily: 'var(--font-sans), system-ui, sans-serif',
                fontWeight: 900,
                fontSize: '22px',
                lineHeight: 1,
                letterSpacing: '-0.025em',
                color: 'var(--accent-ink)',
                marginBottom: '8px',
              }}
            >
              Submit your best goal.
            </div>
            <div
              style={{
                fontFamily: 'var(--font-sans), system-ui, sans-serif',
                fontSize: '13px',
                lineHeight: 1.45,
                color: 'hsl(var(--accent-foreground) / 0.85)',
                marginBottom: '14px',
                maxWidth: '460px',
              }}
            >
              Upload your goal clip to the shared Drive folder. Voting opens after the group stage.
            </div>
            <span
              style={{
                display: 'inline-block',
                fontFamily: 'var(--font-mono), ui-monospace, monospace',
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                color: 'hsl(var(--accent))',
                background: 'var(--accent-ink)',
                border: '1px solid var(--accent-ink)',
                padding: '9px 16px',
                lineHeight: 1,
              }}
            >
              Submit on Drive →
            </span>
          </Link>
        )}

        {tournament.description && (
          <p className="text-muted text-base md:text-lg leading-relaxed max-w-2xl">
            {tournament.description}
          </p>
        )}
      </header>

      <div className="mb-6 md:mb-8">
        {(() => {
          const isOfflineRegistration = tournament.slug === 'eftbl-world-cup';

          if (isOfflineRegistration && tournament.status === 'registration_open') {
            if (player && profileOk && isRegistered) {
              return (
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="label-strong text-status-ok">✓ You're in</span>
                  <span className="label">Registration managed by admin</span>
                </div>
              );
            }
            return (
              <div className="border border-ink-strong bg-card-2 px-5 py-4 max-w-xl">
                <div className="font-mono text-[10px] font-bold tracking-[0.18em] uppercase text-accent mb-2">
                  ★ INVITE ONLY
                </div>
                <div className="text-sm text-ink/80 leading-relaxed">
                  This tournament's registration is managed offline. Contact admin to register.
                </div>
              </div>
            );
          }

          if (isRegistered) {
            return <div className="flex flex-wrap gap-4 items-center">
              <b className="text-accent">✓ You’re registered</b>
              {tournament.status==='registration_open' && <Link className="underline" href={registrationPath(tournament.slug)}>Manage registration</Link>}
            </div>;
          }
          if (!regOpen) return tournament.status==='registration_open' ? <b>Registration closed</b> : null;
          if (capacityFull) return <b>Tournament full</b>;
          return <Link href={registrationPath(tournament.slug)}
            className="inline-block bg-accent text-accent-foreground hover:bg-ink transition-colors px-6 py-3 font-mono text-sm font-bold tracking-wider uppercase">
            Register for tournament →
          </Link>;
        })()}
      </div>

      {isAdmin && (
        <div className="mb-3">
          <div className="font-mono text-[9px] font-bold tracking-[0.18em] uppercase text-status-ok mb-2">
            ADMIN
          </div>
          {tournament.status==='registration_open' && tournament.slug!=='eftbl-world-cup' && <RegistrationLink slug={tournament.slug}/>}
          <div className="flex gap-1.5 flex-wrap">
            {(!conference || tournament.status === 'registration_open') && <Link
              href={`/admin/tournaments/${tournament.slug}/draw`}
              className="font-mono text-[10px] font-bold tracking-[0.14em] uppercase border border-ink-strong text-ink hover:bg-accent hover:border-accent hover:text-accent-foreground transition-colors px-3 py-2 leading-none"
            >
              {conference ? 'Seeds & draw' : drawState.status === 'completed'
                ? 'Draw'
                : drawState.status === 'in_progress'
                ? 'Continue draw'
                : 'Set up draw'}
            </Link>}
            {!conference && drawState.status === 'completed' && (
              <Link
                href={`/admin/tournaments/${tournament.slug}/fixtures`}
                className="font-mono text-[10px] font-bold tracking-[0.14em] uppercase border border-ink-strong text-ink hover:bg-accent hover:border-accent hover:text-accent-foreground transition-colors px-3 py-2 leading-none"
              >
                Fixtures
              </Link>
            )}
            {!conference && hasFixtures && (
              <Link
                href={`/admin/tournaments/${tournament.slug}/matches`}
                className="font-mono text-[10px] font-bold tracking-[0.14em] uppercase border border-ink-strong text-ink hover:bg-accent hover:border-accent hover:text-accent-foreground transition-colors px-3 py-2 leading-none"
              >
                All matches
              </Link>
            )}
            <Link
              href={`/admin/tournaments/${tournament.slug}/manage`}
              className="font-mono text-[10px] font-bold tracking-[0.14em] uppercase border border-ink-strong text-ink hover:bg-accent hover:border-accent hover:text-accent-foreground transition-colors px-3 py-2 leading-none"
            >
              Manage
            </Link>
          </div>
        </div>
      )}

      {isMod && !conference && hasFixtures && (
        <div className="mb-3">
          <div className="font-mono text-[9px] font-bold tracking-[0.18em] uppercase text-status-warn mb-2">
            MOD
          </div>
          <div className="flex gap-1.5 flex-wrap">
            <Link
              href={`/admin/tournaments/${tournament.slug}/queue`}
              className="font-mono text-[10px] font-bold tracking-[0.14em] uppercase border border-ink-strong text-ink hover:bg-warn hover:border-warn hover:text-accent-foreground transition-colors px-3 py-2 leading-none"
            >
              Match queue
            </Link>
          </div>
        </div>
      )}

      <TournamentTabs slug={tournament.slug} hasRules={hasRules} />

      <div className="pt-6">
        {children}
      </div>
    </main>
  );
}

function BannerFallback() {
  return (
    <svg
      viewBox="0 0 1400 440"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full block"
      style={{ color: 'hsl(var(--pitch-lit))' }}
      aria-hidden="true"
    >
      <rect width="1400" height="440" fill="currentColor" />
      <g stroke="rgba(255,255,255,0.18)" strokeWidth="2" fill="none">
        <line x1="700" y1="0" x2="700" y2="440" />
        <circle cx="700" cy="220" r="92" />
        <rect x="0" y="116" width="136" height="208" />
        <rect x="0" y="170" width="52" height="100" />
        <rect x="1264" y="116" width="136" height="208" />
        <rect x="1348" y="170" width="52" height="100" />
      </g>
      <circle cx="700" cy="220" r="4" fill="rgba(255,255,255,0.3)" />
    </svg>
  );
}

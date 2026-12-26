// Carry only a tournament slug across authentication, never a destination URL.
export function registrationSlug(value: unknown): string {
  return typeof value === 'string' && /^[a-z0-9_][a-z0-9_-]{2,79}$/.test(value) ? value : '';
}

export function registrationPath(value: unknown, fallback = '/') {
  const slug = registrationSlug(value);
  return slug ? '/register/' + slug : fallback;
}

export function withRegistration(path: string, value: unknown) {
  const slug = registrationSlug(value);
  return slug ? path + (path.includes('?') ? '&' : '?') + 'join=' + slug : path;
}

export function registrationStatus(
  t: {
    slug: string;
    status: string;
    registration_closes_at: string | null;
    max_participants: number | null;
  },
  count: number,
  now = Date.now(),
) {
  if (t.slug === 'eftbl-world-cup') return 'Invite only';
  if (
    t.status !== 'registration_open' ||
    (t.registration_closes_at && Date.parse(t.registration_closes_at) <= now)
  )
    return 'Registration closed';
  if (t.max_participants && count >= t.max_participants) return 'Tournament full';
  return 'Registration open';
}

// The conference form and the player-facing invitation both use India time,
// independent of the timezone of the Next.js host.
export function conferenceDate(value: string) {
  if (!value) return '';
  const date = new Date(value + '+05:30');
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
}
export function conferenceDateInput(value: string) {
  return new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16);
}

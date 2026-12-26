import test from 'node:test';
import assert from 'node:assert/strict';
import {
  conferenceDate,
  conferenceDateInput,
  registrationPath,
  registrationStatus,
  withRegistration,
} from '../src/lib/registration.ts';

test('account creation, sign-in retries and profile setup preserve only tournament slugs', () => {
  assert.equal(registrationPath('season-01'), '/register/season-01');
  assert.equal(withRegistration('/signup', 'season-01'), '/signup?join=season-01');
  assert.equal(
    withRegistration('/signin?error=retry', 'season-01'),
    '/signin?error=retry&join=season-01',
  );
  assert.equal(withRegistration('/onboarding', 'season-01'), '/onboarding?join=season-01');
  for (const invalid of [
    'https://example.com',
    '//example.com',
    '../admin',
    'foo?x=1',
    '/abc',
    null,
    [],
    {},
  ]) {
    assert.equal(withRegistration('/signin', invalid), '/signin');
    assert.equal(registrationPath(invalid, '/profile'), '/profile');
  }
});

test('registration availability respects capacity, status, deadline and offline entry', () => {
  const t = {
    slug: 'spring-cup',
    status: 'registration_open',
    registration_closes_at: '2027-01-01T12:00:00Z',
    max_participants: 36,
  };
  const end = Date.parse(t.registration_closes_at);
  assert.equal(registrationStatus(t, 35, end - 1), 'Registration open');
  assert.equal(registrationStatus(t, 36, end - 1), 'Tournament full');
  assert.equal(registrationStatus(t, 35, end), 'Registration closed');
  assert.equal(registrationStatus({ ...t, status: 'in_progress' }, 0, end - 1), 'Registration closed');
  assert.equal(registrationStatus({ ...t, slug: 'eftbl-world-cup' }, 0, end - 1), 'Invite only');
});

test('conference deadlines round-trip in India time', () => {
  const input = '2027-01-01T01:30';
  assert.equal(conferenceDate(input), '2026-12-31T20:00:00.000Z');
  assert.equal(conferenceDateInput(conferenceDate(input)), input);
});

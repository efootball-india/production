// PASS-1-AUTH-ACTIONS
'use server';

import { registrationPath, registrationSlug, withRegistration } from '@/lib/registration';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';

function getOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL;
  }
  const headersList = headers();
  const host = headersList.get('host');
  const proto = headersList.get('x-forwarded-proto') ?? 'https';
  return `${proto}://${host}`;
}

/**
 * Convert a username into a synthetic email used internally by Supabase auth.
 * The user never sees this email; they always sign in with their username.
 */
function usernameToEmail(username: string): string {
  return `${username.toLowerCase()}@users.eftbl.app`;
}

function isValidUsername(username: string): boolean {
  return /^[A-Za-z0-9_]{3,24}$/.test(username);
}

export async function signInWithGoogle(formData: FormData) {
  const join = registrationSlug(formData.get('join'));
  const supabase = createClient();
  const origin = getOrigin();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: withRegistration(`${origin}/auth/callback`, join) },
  });
  if (error) redirect(withRegistration(`/signin?error=${encodeURIComponent(error.message)}`, join));
  if (data.url) redirect(data.url);
}

export async function signInWithUsername(formData: FormData) {
  const join = registrationSlug(formData.get('join'));
  const username = ((formData.get('username') as string) ?? '').trim();
  const password = formData.get('password') as string;
  if (!username || !password) {
    redirect(
      withRegistration(`/signin?error=${encodeURIComponent('Username and password required')}`, join),
    );
  }
  if (!isValidUsername(username)) {
    redirect(withRegistration(`/signin?error=${encodeURIComponent('Invalid username format')}`, join));
  }
  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password,
  });
  if (error) {
    redirect(
      withRegistration(`/signin?error=${encodeURIComponent('Invalid username or password')}`, join),
    );
  }
  revalidatePath('/', 'layout');
  redirect(registrationPath(join));
}

export async function signUpWithUsername(formData: FormData) {
  const join = registrationSlug(formData.get('join'));
  const username = ((formData.get('username') as string) ?? '').trim();
  const password = formData.get('password') as string;
  if (!username || !password) {
    redirect(
      withRegistration(`/signup?error=${encodeURIComponent('Username and password required')}`, join),
    );
  }
  if (!isValidUsername(username)) {
    redirect(
      withRegistration(
        `/signup?error=${encodeURIComponent('Username must be 3-24 chars · letters, numbers, underscore')}`,
        join,
      ),
    );
  }
  if (password.length < 8) {
    redirect(
      withRegistration(
        `/signup?error=${encodeURIComponent('Password must be at least 8 characters')}`,
        join,
      ),
    );
  }
  const supabase = createClient();
  // Pre-check that username isn't taken in players table
  const { data: existing } = await supabase
    .from('players')
    .select('username')
    .eq('username', username)
    .maybeSingle();
  if (existing) {
    redirect(
      withRegistration(`/signup?error=${encodeURIComponent('That username is already taken')}`, join),
    );
  }
  const { error } = await supabase.auth.signUp({
    email: usernameToEmail(username),
    password,
  });
  if (error) {
    redirect(withRegistration(`/signup?error=${encodeURIComponent(error.message)}`, join));
  }
  // Sign them in immediately (since email confirmation is off)
  const { error: loginError } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password,
  });
  revalidatePath('/', 'layout');
  if (loginError) redirect(withRegistration('/signin?error=Account+created.+Sign+in+to+continue', join));
  redirect(withRegistration('/onboarding', join));
}

export async function signOut() {
  const supabase = createClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/');
}

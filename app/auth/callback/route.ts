import { registrationPath, registrationSlug, withRegistration } from '@/lib/registration';
// PASS-2-AUTH-CALLBACK
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const join = registrationSlug(searchParams.get('join'));
  const code = searchParams.get('code');
  if (code) {
    const supabase = createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(
        withRegistration(`${origin}/signin?error=${encodeURIComponent(error.message)}`, join),
      );
    }
    // Check if the user has completed onboarding (has a players row)
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: player } = await supabase
        .from('players')
        .select('username')
        .eq('id', user.id)
        .maybeSingle();
      if (!player) {
        return NextResponse.redirect(withRegistration(`${origin}/onboarding`, join));
      }
      return NextResponse.redirect(origin + registrationPath(join));
    }
  }
  return NextResponse.redirect(withRegistration(`${origin}/signin?error=auth_failed`, join));
}

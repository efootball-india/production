import { redirect } from 'next/navigation';
import { getCurrentPlayer } from '@/lib/player';
import Creator from './Creator';

export default async function NewTournamentPage({ searchParams }: { searchParams: { error?: string } }) {
  // The local snapshot has no authentication or writes. Only allow a dry run.
  if (
    process.env.NODE_ENV === 'development' &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === 'http://127.0.0.1:54330' &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === 'local-preview-placeholder'
  ) {
    return <Creator previewOnly />;
  }
  const player = await getCurrentPlayer();
  if (!player) redirect('/signin');
  if (player.role !== 'admin' && player.role !== 'super_admin') {
    redirect('/tournaments');
  }

  return <Creator error={searchParams.error} />;
}

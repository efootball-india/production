import { getConsistencyRanking } from './consistency';
import { createClient } from '@/lib/supabase/server';
import type { Result } from './conference';

export async function conferenceResults(id: string) {
  const { data, error } = await createClient()
    .from('matches')
    .select(
      'id, round, match_number_in_round, matchday, home_participant_id, away_participant_id, status, home_score, away_score, home_pens, away_pens',
    )
    .eq('tournament_id', id);
  if (error) throw error;
  return data as Result[];
}

export async function conferencePlayers(id: string) {
  const { data, error } = await createClient()
    .from('tournament_participants')
    .select('id, player_id, seed, player:players(username, display_name)')
    .eq('tournament_id', id)
    .eq('status', 'registered')
    .order('registered_at')
    .order('id');
  if (error) throw error;
  return data.map((p) => {
    const player = p.player as unknown as { username: string; display_name: string } | null;
    return {
      id: p.id as string,
      playerId: p.player_id as string,
      name: player?.username || player?.display_name || 'Unknown player',
    };
  });
}

export async function seedPlayers(id: string) {
  const [players, ranking] = await Promise.all([conferencePlayers(id), getConsistencyRanking()]);
  const points = new Map(ranking.map((p) => [p.playerId, p.points]));
  return players.map((p) => ({ ...p, points: points.get(p.playerId) ?? 0 }));
}

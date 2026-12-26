'use server';

import { createHash } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getCurrentPlayer } from '@/lib/player';
import { createClient } from '@/lib/supabase/server';
import { logAdminAction } from '@/lib/admin-log';
import {
  conferenceOf,
  competition,
  validDraw,
  validSlots,
  potSlots,
  plan,
  resolveScore,
  type Draw,
  type Phase,
} from '@/lib/conference';
import { seedPlayers, conferencePlayers, conferenceResults } from '@/lib/conference-data';

async function context(form: FormData, allowMod = false) {
  const player = await getCurrentPlayer();
  if (!player || !['admin', 'super_admin', ...(allowMod ? ['moderator'] : [])].includes(player.role))
    redirect('/');
  const db = createClient();
  const slug = String(form.get('slug'));
  const { data: t } = await db
    .from('tournaments')
    .select('id, settings, status, updated_at')
    .eq('slug', slug)
    .single();
  const c = conferenceOf(t?.settings);
  if (!t || !c || !['registration_open', 'in_progress'].includes(t.status)) redirect('/tournaments');
  const url = '/tournaments/' + slug;
  function finish(error?: string, anchor = ''): never {
    revalidatePath(url, 'layout');
    revalidatePath('/register/' + slug);
    revalidatePath('/play');
    revalidatePath('/tournaments');
    redirect(url + (error ? '?error=' + encodeURIComponent(error) : '') + anchor);
  }
  return { db, slug, t, c, player, finish };
}

// Stable primary keys make concurrent publication attempts collide instead of
// creating duplicate fixtures. Each round is one atomic PostgREST insert.
async function insertPhase(id: string, phase: Phase) {
  const rows = phase.games.map((g) => {
    const hash = createHash('sha256')
      .update([id, g.round, g.match_number_in_round].join('/'))
      .digest('hex');
    return {
      id: hash.replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-8$3-a$4-$5'),
      tournament_id: id,
      round: g.round,
      match_number_in_round: g.match_number_in_round,
      matchday: g.matchday,
      home_participant_id: g.home_participant_id,
      away_participant_id: g.away_participant_id,
      status: 'awaiting_result',
    };
  });
  return createClient().from('matches').insert(rows);
}

export async function savePots(form: FormData) {
  const { db, slug, t, c, finish } = await context(form);
  const path = `/admin/tournaments/${slug}/draw`;
  if (c.published || t.status !== 'registration_open') return finish('Roster locked.');
  const potMode = form.get('pot_mode');
  if (potMode !== 'auto' && potMode !== 'manual') redirect(path + '?error=Invalid+pot+mode');
  const settings = { ...t.settings, conference: { ...c, potMode } };
  if (potMode === 'manual') {
    const players = await conferencePlayers(t.id);
    const slots = form.getAll('slot').map((v) => v || null);
    if (!validSlots(slots, plan(c).capacity, players))
      redirect(path + '?error=Roster+changed.+Review+the+pots.');
    settings.manualPots = slots;
  }
  const { error } = await db
    .from('tournaments')
    .update({ settings })
    .eq('id', t.id)
    .eq('status', 'registration_open')
    .eq('updated_at', t.updated_at)
    .select('id')
    .single();
  if (error) redirect(path + '?error=Could+not+save+pots.+Refresh+and+retry.');
  revalidatePath(path);
  revalidatePath('/register/' + slug);
  revalidatePath('/tournaments/' + slug, 'layout');
  revalidatePath(`/admin/tournaments/${slug}/manage`);
  redirect(path + '?saved=1');
}

export async function publishDraw(form: FormData) {
  const { db, slug, t, c, finish } = await context(form);
  if (c.published || t.status !== 'registration_open') return finish('Draw already published.');
  const potMode = form.get('pot_mode');
  if (potMode !== 'auto' && potMode !== 'manual') return finish('Choose a pot mode.');
  const players = await seedPlayers(t.id);
  let draw: Draw;
  try {
    draw = JSON.parse(String(form.get('draw')));
  } catch {
    return finish('Invalid draw.');
  }
  if (
    !validDraw(
      c,
      draw,
      players.map((p) => p.id),
    )
  )
    redirect(`/admin/tournaments/${slug}/draw?error=Check+the+roster+and+draw+again`);
  if (
    potMode === 'auto' &&
    potSlots(players, plan(c).capacity, 'auto').some((p, i) => p?.id !== draw.seeds[i])
  ) {
    redirect(`/admin/tournaments/${slug}/draw?error=Rankings+changed.+Preview+the+draw+again.`);
  }
  const { error } = await db
    .from('tournaments')
    .update({
      settings: {
        ...t.settings,
        manualPots: undefined,
        conference: { ...c, potMode, published: { seeds: draw.seeds, groups: draw.groups } },
      },
      status: 'in_progress',
    })
    .eq('id', t.id)
    .eq('status', 'registration_open')
    .eq('updated_at', t.updated_at)
    .select('id')
    .single();
  if (error) return finish('Could not lock the draw. Refresh and try again.');
  const inserted = await insertPhase(t.id, competition(c, draw, []).phases[0]);
  if (inserted.error)
    return finish('Draw saved. Retry publishing the fixtures below. ' + inserted.error.message);
  finish();
}

export async function advanceConference(form: FormData) {
  const { db, t, c, finish } = await context(form);
  if (!c.published || t.status !== 'in_progress') return finish('Publish the draw first.');
  const results = await conferenceResults(t.id);
  const { phases, champions } = competition(c, c.published, results);
  const phase = phases.at(-1)!;
  if (champions.length && form.get('round') === 'finish') {
    const { error } = await db
      .from('tournaments')
      .update({
        status: 'completed',
        champion_participant_id: champions[0].id,
        champion_declared_at: new Date().toISOString(),
      })
      .eq('id', t.id)
      .eq('status', 'in_progress')
      .select('id')
      .single();
    if (error) return finish(error.message);
  } else {
    if (phase.published || String(phase.round) !== form.get('round'))
      return finish('Check the latest results before advancing.');
    const { error } = await insertPhase(t.id, phase);
    if (error) return finish(error.message);
  }
  finish();
}

export async function scoreConference(form: FormData) {
  const { db, t, c, player, finish } = await context(form, true);
  if (!c.published || t.status !== 'in_progress') return finish('This tournament is closed.');
  const { phases } = competition(c, c.published, await conferenceResults(t.id));
  const phase = phases.filter((p) => p.published).at(-1);
  const game = phase?.games.find((g) => g.result?.id === form.get('match_id'));
  if (!game?.result || !phase) return finish('This round is locked.');
  const anchor = '#game-' + game.result.id;
  if (
    game.leg === 1 &&
    phase.games[game.match_number_in_round]?.leg === 2 &&
    phase.games[game.match_number_in_round].result?.home_score != null
  )
    return finish('The second leg is already recorded.', anchor);
  const number = (name: string) =>
    String(form.get(name) ?? '').trim() === '' ? null : Number(form.get(name));
  let score;
  try {
    score = resolveScore(phase, game, {
      home_score: number('home_score'),
      away_score: number('away_score'),
      home_pens: number('home_pens'),
      away_pens: number('away_pens'),
    });
  } catch (e) {
    return finish((e as Error).message, anchor);
  }
  const { error } = await db
    .from('matches')
    .update({ ...score, status: 'completed', confirmed_at: new Date().toISOString() })
    .eq('id', game.result.id)
    .eq('tournament_id', t.id)
    .select('id')
    .single();
  if (error) return finish(error.message, anchor);
  await logAdminAction({
    tournamentId: t.id,
    actorPlayerId: player.id,
    actionType: 'override_score',
    targetType: 'match',
    targetId: game.result.id,
    metadata: score,
  });
  finish(undefined, anchor);
}

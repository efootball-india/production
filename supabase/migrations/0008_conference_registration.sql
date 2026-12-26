-- Serialize registrations for the last spot with draw publication. The app
-- still checks availability first so players see the reason before submitting.
create or replace function public.guard_conference_roster() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  event public.tournaments%rowtype;
begin
  if tg_op = 'UPDATE' and (old.player_id <> new.player_id or old.tournament_id <> new.tournament_id)
     and exists(select 1 from public.tournaments where id in (old.tournament_id,new.tournament_id) and settings ? 'conference') then
    raise exception 'Cannot transfer a registration';
  end if;
  select * into event from public.tournaments where id = new.tournament_id for update;
  if not (event.settings ? 'conference') then return new; end if;
  if tg_op = 'UPDATE' then
    new.registered_at := old.registered_at;
    if old.status = new.status then return new; end if;
  end if;
  if event.status <> 'registration_open' then raise exception 'Roster locked'; end if;

  if new.status = 'registered' then
    if event.registration_closes_at <= clock_timestamp() then
      raise exception 'Registration closed';
    end if;
    if (select count(*) from public.tournament_participants
        where tournament_id = event.id and status = 'registered') >= event.max_participants then
      raise exception 'Tournament full';
    end if;
    new.registered_at := clock_timestamp();
  end if;
  return new;
end;
$$;

drop trigger if exists conference_roster_guard on public.tournament_participants;
create trigger conference_roster_guard before insert or update of status, player_id, tournament_id, registered_at
  on public.tournament_participants for each row execute function public.guard_conference_roster();

-- A unique participant row survives withdrawal. Let its owner rejoin before
-- the draw using that row, subject to the same deadline and capacity checks.
drop policy if exists "rejoin open conferences" on public.tournament_participants;
create policy "rejoin open conferences" on public.tournament_participants for update to authenticated
  using (player_id = auth.uid() and status = 'withdrawn' and exists (
    select 1 from public.tournaments t where t.id = tournament_id
      and t.settings ? 'conference' and t.status = 'registration_open'
  ))
  with check (player_id = auth.uid() and status = 'registered');

-- Reject a stale draw if a withdrawal or replacement committed after preview.
create or replace function public.check_conference_draw() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  seeds jsonb := new.settings #> '{conference,published,seeds}';
  active integer;
  matches integer;
begin
  if old.status <> 'registration_open' or new.status <> 'in_progress'
     or not (old.settings ? 'conference') then return new; end if;
  select count(*), count(*) filter (where seeds ? p.id::text)
    into active, matches from public.tournament_participants p
    where p.tournament_id = new.id and p.status = 'registered';
  if seeds is null or active <> new.max_participants or matches <> active or jsonb_array_length(seeds) <> active then
    raise exception 'The roster has changed. Review the draw again.';
  end if;
  return new;
end;
$$;

drop trigger if exists conference_draw_guard on public.tournaments;
create trigger conference_draw_guard before update of status on public.tournaments
  for each row execute function public.check_conference_draw();

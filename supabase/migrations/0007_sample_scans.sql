-- Opt-in camera and sync tests. Existing and older clients only read player_match_scans.
begin;
create table public.player_sample_scans (
  like public.player_match_scans including defaults including constraints including indexes,
  foreign key (player_id) references public.players(id) on delete cascade
);
alter table public.player_sample_scans enable row level security;
revoke all on table public.player_sample_scans from public, anon, authenticated;
grant select, insert, delete, update (played_on, self_index, minutes, revision)
  on table public.player_sample_scans to authenticated;
create policy "Players manage their own sample scans" on public.player_sample_scans
  for all to authenticated
  using (player_id = (select auth.uid()))
  with check (player_id = (select auth.uid()));
notify pgrst, 'reload schema';
commit;

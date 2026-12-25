-- Private scan reports are independent of tournament results.
begin;
create table public.player_match_scans (
  player_id uuid not null references public.players(id) on delete cascade,
  scanned_at bigint not null check (scanned_at between 1 and 8640000000000000),
  report jsonb not null,
  played_on date,
  self_index smallint check (self_index between 0 and 5),
  minutes smallint check (minutes between 1 and 120),
  revision integer not null default 1 check (revision > 0),
  primary key (player_id, scanned_at),
  check (octet_length(report::text) <= 16384
    and jsonb_typeof(report) = 'object'
    and report ?& array['mode','scope','names','score','stats']
    and report - array['mode','scope','names','score','stats'] = '{}'::jsonb
    and (report->>'mode' in ('1v1','Co-op')) is true
    and (report->>'scope' in ('teams','players')) is true
    and jsonb_typeof(report->'names') = 'array'
    and jsonb_array_length(report->'names') between 1 and 6
    and jsonb_typeof(report->'score') = 'array'
    and jsonb_array_length(report->'score') = 2
    and jsonb_typeof(report->'stats') = 'object'
    and (self_index is null or self_index < jsonb_array_length(report->'names')))
);
alter table public.player_match_scans enable row level security;
revoke all on table public.player_match_scans from public, anon, authenticated;
grant select, insert, delete, update (played_on, self_index, minutes, revision)
  on table public.player_match_scans to authenticated;
create policy "Players manage only their own scans" on public.player_match_scans
  for all to authenticated
  using (player_id = (select auth.uid()))
  with check (player_id = (select auth.uid()));
notify pgrst, 'reload schema';
commit;

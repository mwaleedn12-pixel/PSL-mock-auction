-- Application-level rollback snapshots only. Keep the archive outside exposed schemas.
create schema hd_ops;
revoke all on schema hd_ops from public, anon, authenticated, service_role;
create table hd_ops.snapshots (
  taken_at timestamptz primary key default now(),
  payload jsonb not null
);
create table hd_ops.checks (
  checked_at timestamptz primary key default now(),
  clock_ok boolean not null, backup_ok boolean not null,
  overdue integer not null, failed_jobs integer not null, database_bytes bigint not null
);
revoke all on all tables in schema hd_ops from public,anon,authenticated,service_role;
alter table hd_ops.snapshots enable row level security;
alter table hd_ops.checks enable row level security;

create function hd_ops.snapshot() returns void language plpgsql set search_path=pg_catalog as $$
declare data jsonb;
begin
  if not pg_try_advisory_xact_lock(73062114) then return; end if;
  -- One MVCC snapshot for the related tables. Exclude auth secrets and invite tokens.
  select jsonb_build_object(
    'hd_rooms', (select jsonb_agg(t) from public.hd_rooms t),
    'hd_seats', (select jsonb_agg(t) from public.hd_seats t),
    'hd_chat', (select jsonb_agg(t) from public.hd_chat t),
    'hd_lists', (select jsonb_agg(t) from public.hd_lists t),
    'hd_visits', (select jsonb_agg(t) from public.hd_visits t),
    'psl_auction_rooms', (select jsonb_agg(t) from public.psl_auction_rooms t),
    'psl_auction_events', (select jsonb_agg(t) from public.psl_auction_events t),
    'psl_auction_bids', (select jsonb_agg(t) from public.psl_auction_bids t),
    'psl_user_roles', (select jsonb_agg(t) from public.psl_user_roles t),
    'psl_private_team_state', (select jsonb_agg(t) from public.psl_private_team_state t),
    'psl_auction_owner_messages', (select jsonb_agg(t) from public.psl_auction_owner_messages t),
    'psl_platform_defaults', (select jsonb_agg(t) from public.psl_platform_defaults t),
    'psl_reviews', (select jsonb_agg(t) from public.psl_reviews t),
    'psl_viewer_reviews', (select jsonb_agg(t) from public.psl_viewer_reviews t)
  ) into data;
  insert into hd_ops.snapshots(payload) values(data);
  delete from hd_ops.snapshots where taken_at < now()-interval '7 days';
end $$;

create function hd_ops.monitor() returns void language sql set search_path=pg_catalog as $$
  insert into hd_ops.checks(clock_ok,backup_ok,overdue,failed_jobs,database_bytes)
  select exists(select from cron.job j join cron.job_run_details d using(jobid)
     where j.jobname='hd-staging-clock' and j.active and d.status='succeeded' and d.end_time>now()-interval '30 seconds'),
    exists(select from hd_ops.snapshots where taken_at>now()-interval '7 hours'),
    (select count(*) from public.hd_rooms where state->>'auctionStatus'='Live' and
      least((state->>'timerExpiresAt')::bigint,(state#>>'{rtmState,expiresAt}')::bigint,
      (state#>>'{announcementOverlay,expiresAt}')::bigint) < extract(epoch from now())*1000-10000),
    (select count(*) from cron.job j join cron.job_run_details d using(jobid)
      where j.jobname in ('hd-staging-clock','hd-monitor','hd-snapshot') and d.status='failed' and d.start_time>now()-interval '5 minutes'),
    pg_database_size(current_database());
  delete from hd_ops.checks where checked_at < now()-interval '7 days';
$$;
revoke all on all functions in schema hd_ops from public,anon,authenticated,service_role;
select hd_ops.snapshot();
select hd_ops.monitor();
select cron.schedule('hd-snapshot','17 */6 * * *','select hd_ops.snapshot()');
select cron.schedule('hd-monitor','*/5 * * * *','select hd_ops.monitor()');

-- Read only. Run as a project operator after the rooms migration.
-- Healthy rooms have no stalled clocks, missing hosts or unexpected grants.
with clocks as (
  select room_id, least((state->>'timerExpiresAt')::bigint,
    (state#>>'{rtmState,expiresAt}')::bigint,
    (state#>>'{announcementOverlay,expiresAt}')::bigint) as deadline
  from public.hd_rooms where state->>'auctionStatus'='Live'
)
select count(*) as live_rooms,
  count(*) filter(where deadline < extract(epoch from now())*1000-5000) as stalled_clocks,
  (select count(*) from public.hd_rooms r where not exists(
    select from public.hd_seats s where s.room_id=r.room_id and s.user_id=r.host_id and s.role='admin'
  )) as missing_hosts,
  (select count(*) from public.hd_sessions where until_at < now()-interval '5 seconds') as expired_sessions
from clocks;

select c.relname as unexpected_table_access
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' and left(c.relname,3)='hd_'
and (not c.relrowsecurity or has_table_privilege('anon',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')
  or has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')
  or (c.relname not in ('hd_rooms','hd_visits') and has_table_privilege('anon',c.oid,'SELECT'))
  or (c.relname in ('hd_sessions','hd_invites') and has_table_privilege('authenticated',c.oid,'SELECT')));

select p.proname as unexpected_function_access
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and left(p.proname,3)='hd_'
and ((p.proname not in ('hd_code','hd_room_access') and has_function_privilege('anon',p.oid,'EXECUTE'))
  or (p.proname in ('hd_tick','hd_revision','hd_can_buy') and has_function_privilege('authenticated',p.oid,'EXECUTE')));

select to_regclass('cron.job') is not null as scheduler_installed;

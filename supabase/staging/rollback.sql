-- Roll back the feature flag first. Retain the staging tables for export and recovery.
begin;
do $$
declare fn record;
begin
 if to_regclass('cron.job') is not null then
   perform cron.unschedule(jobid) from cron.job where jobname='hd-staging-clock';
 end if;
 for fn in select oid::regprocedure sig from pg_proc where pronamespace='public'::regnamespace
   and proname in ('hd_room_access','hd_code','hd_create','hd_private','hd_visit','hd_owner','hd_save','hd_step') loop
   execute format('revoke execute on function %s from public,anon,authenticated',fn.sig);
 end loop;
end $$;
revoke all on public.hd_rooms,public.hd_visits,public.hd_seats,public.hd_chat,public.hd_lists from anon,authenticated;
commit;

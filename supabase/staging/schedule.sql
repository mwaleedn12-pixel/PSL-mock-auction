-- Run after the rooms migration with pg_cron enabled on the staging database.
select cron.schedule('hd-staging-clock','1 second','select public.hd_tick()');

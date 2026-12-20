-- Run once after role_security.sql on Supabase with Cron enabled.
-- Reusing the job name updates its schedule.
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('psl-auction-clock','1 second','SELECT public.psl_tick()');

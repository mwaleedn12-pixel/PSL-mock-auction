# Hammerdown isolated auction rehearsal

This is an opt-in environment for new auctions. The default build continues using the existing shared room. No existing auction, owner seat, invitation or bid is migrated by this script. Finish any active auction before switching environments.

## Install in a disposable staging project

1. Start with the app's existing Supabase schema, role and account functions, Auth, and Realtime publication. Use test accounts and a separate staging mail service. Take a backup and verify it restores to a separate instance.
2. From the repository root run `node scripts/build-rooms.cjs`. Review and apply `build/rooms-staging.sql` once as the database owner. It includes the owner validations and the current anthem filenames. The two SQL source fragments in this directory cannot be installed separately.
3. Enable pg_cron and run `supabase/staging/schedule.sql`. Check that the named job runs successfully every second, including when all browsers are closed. Monitor job failures, database warnings and expired active lots.
4. Point the frontend's Supabase URL and publishable key at staging. Set `NEXT_PUBLIC_ISOLATED_ROOMS=true` before `npm run build`, then restart the server. Keep server secrets out of public variables.
5. Create two new rooms using separate hosts. Send distinct test invitations and viewer links. Verify that an invitation can only be redeemed once in its own room. Treat viewer URLs and codes as shared read access. Test private lists and chat with different accounts.

## Verification

For a local rehearsal with the PostgreSQL binaries on PATH, run `node scripts/postgres-rehearsal.test.cjs` from the repository root. It creates a password-protected temporary cluster listening only on loopback, uses synthetic users in two rooms and checks a dump and restore in a second database. It does not connect to the configured Supabase instance.

Run `supabase/staging/health.sql` as the database operator. Investigate any stalled clocks, expired sessions, missing hosts or unexpected privileges. Check the scheduled job separately after at least ten seconds with the query below. Expect one active job with a recent successful run when job history is enabled.

```sql
select j.active, j.schedule, r.status, r.end_time
from cron.job j
left join lateral (
  select status, end_time from cron.job_run_details
  where jobid=j.jobid and end_time is not null
  order by end_time desc limit 1
) r on true
where j.jobname='hd-staging-clock';
```

Run `node scripts/rooms.test.cjs`, `node scripts/auction-flow.test.cjs --isolated` and `node scripts/auction-flow.test.cjs`. These use embedded Postgres and simulated clients. The tests call the clock function directly. They cannot confirm scheduler delivery or hosted RLS and Realtime behavior.

Before a production rollout, check email verification and recovery on staging, Super Admin access, guest restrictions, Realtime reconnection, simultaneous auctions and eight competing owners. Close the host during each RTM stage. Verify a single settlement, one purse deduction and the correct next lot. Test on physical iOS and Android devices. Review grants, rotate previously shared credentials and measure sustained load.

## Rollback

Stop staging traffic, unset the flag and rebuild the previous frontend against its original environment. Run `supabase/staging/rollback.sql` on staging to unschedule the clock and revoke client access while retaining the tables. Rehearse restoration from backup before rollout. Reapplying the creation script over existing tables will fail.

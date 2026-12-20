# PSL Auction

A Next.js and Supabase mock auction for eight franchises. Each installation hosts one shared room. Prices are in whole PKR.

## Run locally

Use Node 22 or 24, then run `npm ci` and `npm run dev`. Open [the home page](http://localhost:3000).

Without Supabase the app opens a local practice room. Open **Admin login** and create a demo admin using test credentials. Only the admin signs in. Follow **Rules → Player pool → Retentions → Invitations → Go live**. On the invitation step, generate a link for a franchise and use **Test in new tab** to try the owner and viewer screens separately. Keep the admin tab open for automatic advancement.

This demo shares room data only across tabs of the same browser profile. Access checks use browser storage and provide no production security. Keep the owner tab open after using the single-use invitation. Reloading preserves the tab session. Use a fresh browser profile for another clean demo.

## Shared auction

1. In the Supabase SQL Editor run [schema.sql](supabase/schema.sql), then [role_security.sql](supabase/role_security.sql). Existing rooms with the base schema can rerun the role migration. Apply it before switching clients. Existing results and players are preserved. To switch an old pool to the new roster, use **New auction** only when you are ready to clear that room's results.
2. Enable Supabase Cron and run [clock.sql](supabase/clock.sql). Confirm the job appears in the Cron dashboard. It calls the database every second even when all browsers are closed. Without Cron, any connected screen can wake the clock. The database decides which transitions are due.
3. Copy [.env.example](.env.example) to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` locally and in the deployment environment. Rebuild with `npm run build`. Keep service keys out of the client. Allow the deployed `/reset-password` URL in Supabase Auth redirect settings.
4. Sign up under **Admin**, then confirm the email. The project owner must replace the example email in [approve_auctioneer.sql](supabase/approve_auctioneer.sql) and run it once per trusted admin. Legacy unapproved admins also need approval.
5. The admin can set the timer, late-bid window, order, quotas, purse, trading windows, retentions and unsold round. Save setup changes before starting. Local scheduled time is stored as UTC. Only one shuffled queue is created. The shared room stores the active lot ID, deadline, bids, results, balances and RTM stage.
6. Under **Invitations**, share each team link privately. One code is valid for 72 hours and one claim. Reissuing invalidates the previous code. Enable anonymous sign-ins for guest owners and apply the updated role migration. The owner enters a display name. An anonymous identity and the valid invite bind that browser to one franchise. Preserve its session. **Email invite** opens a draft in the default mail application for the admin to review and send.
7. The viewer link and code locate the public read-only room. The viewer code gates navigation in the UI. Public auction data remains readable through the database API. Owner wishlists and participant chat are separate from public data. Trade proposals and notes belong to the public room.

## Players and retention

The historical list uses the [PCB's 11 February 2026 team breakdown](https://www.pcb.com.pk/press-release-detail/hbl-psl-makes-history-with-first-ever-player-auction-as-eight-franchise-rosters-completed.html), before later trades and replacements. The summary gives 141 players. The named lists contain 103 auction buys, 31 retentions, seven direct signings and [Kashif Ali from Peshawar’s development programme](https://www.dawn.com/news/1972508/player-auction-for-pakistan-super-league-11-commences-in-lahore). His price follows the PCB list. Maaz Sadaqat's missing amount comes from [TruEleven](https://trueleven.io/auction/2026/) and [HUM News](https://www.humenglish.com/news/139145/psl-sialkot-hyderabad-franchises-unveil-retentions). Rawalpindiz has the Rawalpindi roster. The [renamed Multan franchise](https://www.pcb.com.pk/press-release-detail/multan-sultans-stage-hbl-psl-comeback-ahead-of-11th-edition.html) has the former Sialkot roster.

The initial mock opening bid is PKR 6,000,000. Edit prices and eligibility under **Players**. The admin sets the mock rules and confirms uncapped U23 and Emerging eligibility. A player can count towards both requirements. The dynamic overseas limit is 5 at squad sizes up to 17, 6 up to 19 and 7 at 20, unless overridden. Every bid reserves PKR 6,000,000 per outstanding minimum squad slot.

Upload a CSV, Excel or JSON list or paste CSV under **Player pool**. Include Name and BasePrice. Optional columns include Role, Nationality, Category, U23, Uncapped, Age and PreviousTeam. Team IDs are iu, kk, lq, pz, qg, raw, ms and hhk. Choose replace or append. Retentions survive replacement.

Optional profile lookup sends the name in a profile request to IPL.com. It checks both name and country, uses only the T20 career row and looks for a named portrait. Supply country explicitly for overseas players. Check possible namesakes and spelling variants before starting. Missing data stays blank. Keep the import tab open until completion. Stats and downloadable portraits up to 1 MiB are cached in the database, with a source link and retrieval time. A portrait can fall back to the publisher URL if caching is unavailable. Refresh the current pool to check for updated information.

## Settlement

The database serializes bids and transitions, rejects stale lot IDs and ignores late bids. The previous franchise can exercise RTM when eligible. The highest bidder gets one whole-PKR final offer strictly above its last bid. Matching charges the previous franchise one card and the revised amount. Declining or timing out awards the player to the highest bidder at the latest valid amount. Each decision window lasts 30 seconds.

After completion the admin can bring back all unsold players, review owner nominations and manually select players, or end the auction. A new round starts only after the previous queue is exhausted.

## Checks

Run `npm run build`, `node tests/profile.cjs` and `node tests/roster.cjs`. Run [roles.sql](tests/roles.sql) and [clock.sql](tests/clock.sql) as an administrator on an **empty disposable test database** after both base migrations, with Cron disabled. They use temporary identities and rolled-back fixtures.


For the full browser workflow, start a clean demo build on localhost. With `playwright-core` installed in the test environment and `CHROME_BIN` pointing to Chromium, run `node tests/flow.cjs`. Set `PORT` if the server uses a port other than 3000. This opens a temporary browser context with an admin, two owners and two viewers. It checks private invite reuse, role controls, bid synchronization, both RTM outcomes and the mobile layout.

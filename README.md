# PSL 12 Automated Mock Auction Management System

A web-based real-time automated cricket auction management platform for conducting virtual PSL 12 player auctions with multi-franchise owners.

![PSL 12 Mock Auction](https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=1200&auto=format&fit=crop&q=80)

---

## 🏏 Key Features

- **Automated Live Auction Engine**:
  - Server-synchronized countdown timer with automatic last-second bid extensions (+5s on bids within 5s).
  - State machine: Draft → Configuration → Ready → Live → Paused → Completed.
  - Automatic sold finalization to highest valid bidder upon timer expiration.
  - Automatic unsold classification when no valid bids are placed.
  - Real-time cross-tab synchronization (`BroadcastChannel` & state persistence).

- **Realistic Bidding Rules & Validation (FR-07, FR-10)**:
  - Minimum bid increment brackets (5 Lakh, 10 Lakh, 25 Lakh, 50 Lakh).
  - Minimum reserve purse enforcement: guarantees team retains enough budget to complete minimum squad size (`16`).
  - Maximum squad capacity (`20`) & maximum overseas player (`6`) limits strictly enforced.
  - Quick increment buttons (+10L, +25L, +50L) and custom bid placements.

- **Franchise Skip / Pass & Out Functionality (FR-09)**:
  - **Skip / Pass**: Temporarily skip bidding on current player (can re-enter before sale).
  - **Out / Withdraw**: Permanently withdraw from current player's auction.
  - **Automatic Early Finalization**: If all non-leading franchises withdraw, system sells to the leading bidder immediately without waiting for timer expiry!
  - Leading bidder withdrawal protection: Leading team cannot withdraw from its own bid.

- **Pre-Auction Retentions & Direct Signings (FR-15)**:
  - Assign star players to franchises before live bidding begins.
  - Automatically updates squad count and deducts contract value from initial purse.

- **Unsold Players Round 2 (FR-14)**:
  - One-click trigger for a second round of auctions for unsold players with 20% discount.

- **Multi-Format Player Document Extraction (FR-03)**:
  - Extracts player records from CSV, Excel (.xlsx/.xls), JSON, TXT, and scanned formats.
  - Automatic column recognition for Name, Category, Role, Base Price, and Nationality.
  - In-flight duplicate detection and editable table review before approving import.

- **Squad Management & Interactive Playing XI Builder (FR-12)**:
  - Interactive green turf cricket field visualizer.
  - Designate Captain (C) and Vice-Captain (VC).
  - 4 Overseas players in playing XI rule enforcement.

- **Trade Centre (FR-16)**:
  - Player-for-player and player-plus-money trades between franchises with Auctioneer approval workflow.

- **Audio & Voice Announcer Engine**:
  - Web Audio API synthesizer: Electronic bid chimes, outbid alert, last-seconds urgent countdown ticking, and realistic wooden gavel strike sound.
  - Web Speech API voice announcements: "Player sold to Lahore Qalandars for 3.5 Crore!"

- **Analytics & Comparisons (FR-17, FR-18, FR-19)**:
  - Recharts: Purse spent vs remaining, spending by category, domestic vs overseas investment, playing role expenditures, and top expensive signings.

- **Final Reports & Export (FR-21, FR-22)**:
  - Multi-sheet Excel workbook (.xlsx) export.
  - Full CSV export.
  - Formatted PDF download.
  - Real-time searchable activity audit log.

---

## 🛠 Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Icons**: Lucide React
- **Charts**: Recharts
- **Spreadsheets & Data**: SheetJS (XLSX), PapaParse
- **PDF Generation**: jsPDF, jsPDF-AutoTable
- **Celebration Effects**: Canvas Confetti
- **Audio**: Web Audio API & Web Speech Synthesis

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+ (tested on Node v24)
- npm or yarn

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd "PSL mock Auction"

# Install dependencies
npm install

# Run the local development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build

```bash
npm run build
npm start
```

---

## 🌐 Deploy to Vercel

1. Push this repository to GitHub:
   ```bash
   git add .
   git commit -m "feat: complete PSL 12 automated mock auction manager"
   git remote add origin https://github.com/<your-username>/psl-12-mock-auction-manager.git
   git push -u origin main
   ```
2. Import the repository in [Vercel](https://vercel.com/new).
3. Framework Preset will automatically detect **Next.js**.
4. Click **Deploy**!

## 🔐 Secure Multi-User Setup

The app has three roles: public spectators, team owners, and the auctioneer. Real privileged accounts require Supabase; without Supabase the app runs as a local demo and cannot sign in an auctioneer.

1. Create a Supabase project and run `supabase/schema.sql`, then `supabase/role_security.sql` in the SQL Editor, in that order. If those scripts were already run, rerun `role_security.sql` to add the verified-auctioneer signup trigger.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `.env.local` and your deployment environment. Do not add a service-role key to the browser app.
3. In Supabase Auth settings, keep email confirmations enabled. Auctioneers create individual accounts from **Auctioneer Login → Create your own account**. The database grants the internal `admin` role after the account's email is confirmed; no project-owner role assignment is required. Each auctioneer has a separate Supabase Auth user. This open signup flow lets any verified email address become an auctioneer, so use it only for a private mock-auction project.
4. Sign in to the Auctioneer Room, open the franchise lobby, and generate a one-time invite for each team. Share each code privately; it expires after 72 hours and can be used once.
5. Team owners open `/join`, choose their franchise, and register with the invite code. Spectators can open the public auction link without an account.

Disable Confirm email in Supabase Auth for immediate signup. Owners claim their team using the one-time invitation link. Auctioneers can request a password reset from the login screen. Add `http://localhost:3000/reset-password` and your production `/reset-password` URL under **Authentication → URL Configuration → Redirect URLs** so recovery links can return to the app. Auction state writes are checked by database role and team. Watchlists are stored per franchise under RLS, and owner-channel messages use a separate authenticated table. Public room state omits both. Spectators have read-only access in secure cloud mode.

---

## 📄 License

MIT License. Prepared for PSL 12 Mock Auction.



### Owner controls and session recovery

Apply `supabase/owner_actions.sql` after `schema.sql` and `role_security.sql`. Then apply `supabase/account.sql` for account updates, reviews and deletion protections. Reapply `supabase/owner_actions.sql` to enable the choice of paying team in trades. It grants public room reads under the existing room policy, authenticated profile reads under row-level security, and a transaction for owner-only actions. Keep role tables private. Use the Supabase email provider setting to turn off Confirm email for immediate signup.

Use `node scripts/role-views.test.cjs` to check rendered permissions. To test the migration without touching Supabase, install `@electric-sql/pglite` temporarily and run `node scripts/owner-actions.test.cjs`. The latter creates an in-memory database with mock user IDs.

Unpublished drafts are stored in IndexedDB per account and device. Only the active room is shared. Owners use their invitation link to join, then sign in from the homepage. The room tabs use URL fragments, and the dashboard remembers the selected tab per auction in session storage.


### Player catalogues and attendance

The PSL 12 starter pool contains 309 players with 305 photos. The full catalogue has 322 players and 318 photos. In Players, open Add from a player catalogue and use Tick all to include the extra 13. The separate PSL 11 history contains 188 prices across eight franchises. Six names have no match in the starter pool. Squad replacements and manual links are scoped to the current auction.

Run `node scripts/catalogue.cjs` to check prices, names, photo files and historical links. The optional `--sql` flag emits a one-time migration for the original 322-player starter room. Review the generated SQL before use. It replaces starter players in a ready room and sets the pre-auction quotas to seven combined and three direct, including up to two additional direct signings.

Run `node --env-file=.env.local scripts/presence.test.cjs` with a Node version that provides WebSocket. It creates a temporary Supabase channel and verifies arrivals, departures and duplicate-tab counting. Presence is a display indicator only. The server checks user roles separately for owner actions.

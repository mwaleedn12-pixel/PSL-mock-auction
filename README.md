# PSL 12 Automated Mock Auction Management System

A web-based real-time automated cricket auction management platform for conducting virtual PSL 12 player auctions with multi-franchise owners.

![PSL 12 Mock Auction](https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=1200&auto=format&fit=crop&q=80)

---

## 🏏 Key Features

- **Automated Live Auction Engine**:
  - Shared countdown with a 10-second minimum remaining after each bid.
  - State machine: Draft → Configuration → Ready → Live → Paused → Completed.
  - Automatic sold finalization to highest valid bidder upon timer expiration.
  - Automatic unsold classification when no valid bids are placed.
  - Supabase Realtime updates with a polling fallback. Local demo tabs use browser storage.

- **Realistic Bidding Rules & Validation (FR-07, FR-10)**:
  - Minimum bid increment brackets (2.5 Lakh, 5 Lakh, 10 Lakh, 15 Lakh).
  - Minimum reserve purse enforcement: guarantees team retains enough budget to complete minimum squad size (`16`).
  - Maximum squad capacity (`20`) & overseas player limits (5–7 by squad size) strictly enforced.
  - Quick increment buttons (+2.5L, +5L, +10L) and custom bid placements.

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

- Node.js 24 recommended
- npm or yarn

### Installation

```bash
# Clone the repository
git clone https://github.com/mwaleedn12-pixel/PSL-mock-auction.git
cd PSL-mock-auction

# Install dependencies
npm ci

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

## Multi-user setup

Without Supabase the app is a local preview. It has no auctioneer login. For a shared auction, use the following steps.

1. In the Supabase SQL Editor run `supabase/schema.sql`, then `supabase/role_security.sql`. For an existing project with the room tables, rerun just `role_security.sql` before deploying the updated app.
2. Create or choose a trusted, confirmed account under **Authentication → Users**. In `supabase/approve_auctioneer.sql` replace the example email with that account's email. Run the file in the SQL Editor. Repeat for each trusted auctioneer.
3. Copy `.env.example` to `.env.local` and fill in the Supabase project URL and public anon key. Use the same two environment variables in Vercel and rebuild. Keep the service-role key out of the app.
4. Sign in at `/admin`. In the franchise lobby generate a private invite per owner. Each code is valid once for 72 hours. A replacement code invalidates the earlier one.
5. Owners register at `/join`. If email confirmation is enabled, confirm the email, sign in at `/join`, select the same franchise and enter its code. A signed-in owner needs no code on later visits.
6. Share `/auction?role=spectator` with viewers. Keep an auctioneer tab open during the auction. That tab handles automatic sales, RTM timeouts and queue progression. Database checks enforce the bid deadline even while the auctioneer is offline.

**Upgrading an older project** requires approval of existing auctioneers once. Earlier versions allowed self-registration. The migration preserves users and owner assignments, disables unapproved auctioneers and leaves approved accounts active on reruns. Review existing team assignments before opening the room. Reissue any unused invitations created by untrusted accounts. Old clients must reload after deployment.

For password resets, allow `http://localhost:3000/reset-password` and your deployed `/reset-password` URL in Supabase Auth redirect settings.

### Permissions

| Role | Access |
| --- | --- |
| Spectator or unassigned user | Read public auction updates, squads, players, analytics, public messages and reports. An unassigned account can claim an invitation. |
| Team owner | Bid, pass, withdraw, save a lineup and manage a private watchlist for the assigned franchise. Respond to eligible RTM prompts. Send messages and propose trades. Only the recipient can accept or reject a pending offer. Only the sender can cancel it. |
| Approved auctioneer | Manage invites, settings, players, retentions, timer, results, simulation, lineups and moderation. Approve accepted trades or reject open offers. Private watchlists stay with their owners. |

Trade offers and notes are part of the public room data. Keep private strategy in the team watchlist. The owners channel is shared by all team owners and approved auctioneers. Room codes are public labels. They grant no access.

Trades are available before or after the auction when enabled. The receiving team accepts the offer first. Only final auctioneer approval moves the players and optional cash.

### Checks

Run `npm run build` to compile and type-check. Run `tests/roles.sql` only against a disposable, empty Supabase test database after both migrations. The script uses temporary test accounts, checks allowed and denied actions, and rolls its changes back. It must run as a database administrator with permission to switch roles.

---

## 📄 License

MIT License. Prepared for PSL 12 Mock Auction.


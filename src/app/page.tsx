"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  Eye,
  Gavel,
  Mail,
  Radio,
  Settings2,
  Users,
  Trophy,
  Timer,
  Heart,
  FileChartColumn,
  Play,
} from "lucide-react";
import { useAuction } from "@/context/AuctionContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { Brand, ThemeSwitch } from "@/components/Navbar";
import { AuctionIllustration } from "@/components/AuctionIllustration";
import { FranchiseLogo } from "@/components/FranchiseLogo";
import { formatPKR } from "@/lib/rules";

const steps = [
  [Gavel, "Admin login", "Sign in or create an admin account to open the control room."],
  [
    Settings2,
    "Set the rules",
    "Set the purse, squad limits and timer. Review players, import a list and confirm retentions.",
  ],
  [
    Mail,
    "Invite everyone",
    "Send one private link per franchise. Share a separate viewer link or code with your audience.",
  ],
  [
    Radio,
    "Go live",
    "Start now or schedule the auction. Owners bid and viewers follow each sale and squad update.",
  ],
] as const;
const features = [
  [
    Timer,
    "Auction clock",
    "Reset the countdown after late bids and settle sold or unsold players automatically.",
  ],
  [
    Users,
    "Player pool",
    "Review the PSL roster or import a spreadsheet. Choose list order or a random draw.",
  ],
  [Trophy, "Squad rules", "Set overseas, U23 and Emerging limits, retentions and right-to-match cards."],
  [Heart, "Owner wishlist", "Shortlist targets privately and track available slots and remaining purse."],
  [Gavel, "Unsold round", "Bring back all unsold players or review nominations from franchise owners."],
  [FileChartColumn, "Results", "Compare squads, see the final prices and download auction reports."],
] as const;

export default function Home() {
  const a = useAuction();
  const [tour, setTour] = useState(0);
  const admin = a.role === "admin",
    owner = a.role === "team_owner";
  const host = admin ? "Control room" : owner ? "My auction" : "Admin login";
  const hostURL = owner ? "/auction" : "/admin";
  const p = a.currentPlayer;
  const active = a.auctionStatus === "Live" || a.auctionStatus === "Paused";
  const actions = (
    <div className="home-actions">
      <Link href={owner ? "/auction" : admin ? "/admin" : "/join"} className="action">
        {owner ? "Resume bidding" : admin ? "Manage auction" : "Join as owner"} <ArrowRight size={18} />
      </Link>
      <a
        target={admin || owner ? "_blank" : undefined}
        rel="noopener noreferrer"
        href="/watch"
        className="quiet"
      >
        <Eye size={18} /> Join as viewer
      </a>
    </div>
  );
  return (
    <main className="landing">
      <div className="wrap">
        <header className="home-nav">
          <Brand />
          <nav>
            <a href="#how">How it works</a>
            <a href="#teams">Teams</a>
            <a href="#features">Features</a>
          </nav>
          <ThemeSwitch />
          <Link href={hostURL} className="action">
            {host}
            <ArrowRight size={16} />
          </Link>
        </header>
        <section className="hero">
          <div>
            <div className="kicker">HBL PSL &nbsp; / &nbsp; Season 12</div>
            <h1>
              Run your PSL
              <br />
              auction, <span>live.</span>
            </h1>
            <p>
              Set the rules, invite the eight franchises and follow every bid from the first player to the
              final squad.
            </p>
            {actions}
            <div className="tour-link">
              <a href="#how">
                <Play fill="currentColor" size={14} /> How it works
              </a>
              <span>Only admins need to sign in</span>
            </div>
          </div>
          <AuctionIllustration />
        </section>
        <section className="score-strip" aria-label="Auction overview">
          <div>
            <span className="room-tag">
              <Radio size={16} />
              {isSupabaseConfigured() ? a.auctionStatus : "Local demo"}
            </span>
          </div>
          {[
            [a.franchises.length, "Franchises"],
            [a.players.length, "Players"],
            [a.players.filter((p) => p.status === "sold").length, "Players sold"],
            [formatPKR(a.settings.totalPursePerTeam), "Team purse"],
          ].map(([n, label]) => (
            <div key={label}>
              <b>{n}</b>
              <span>{label}</span>
            </div>
          ))}
        </section>
        <section id="teams" className="teams">
          <div>
            <div className="kicker">Franchises</div>
            <h2>All eight PSL teams</h2>
            <p>Each owner gets a private invitation to manage their own squad and purse.</p>
          </div>
          <ul>
            {a.franchises.map((f) => (
              <li
                key={f.id}
                style={{
                  backgroundImage:
                    "radial-gradient(ellipse at 50% 0%, " + f.primaryColor + "40, transparent 92%)",
                }}
              >
                <FranchiseLogo franchise={f} size={56} />
                {f.name}
              </li>
            ))}
          </ul>
        </section>
        <section id="how" className="home-section">
          <div className="kicker">From setup to the final bid</div>
          <h2>How it works</h2>
          <ol className="steps">
            {steps.map(([Icon, title, body], i) => (
              <li key={title}>
                <div className="flex justify-between">
                  <Icon />
                  <b>0{i + 1}</b>
                </div>
                <h3>{title}</h3>
                <p>{body}</p>
              </li>
            ))}
          </ol>
          <div className="room-tour">
            <div>
              <h2>Inside the auction room</h2>
              <div className="tabbar my-5">
                {["Admin", "Owner", "Viewer"].map((t, i) => (
                  <button key={t} aria-pressed={tour === i} onClick={() => setTour(i)}>
                    {t}
                  </button>
                ))}
              </div>
              <p>
                {
                  [
                    "Manage the timer, pause play and close bidding from the control room.",
                    "Open your private link, enter your name and bid for your team. Your wishlist stays private.",
                    "Use the viewer code or link to follow the auction, see team budgets and explore squads in read-only mode.",
                  ][tour]
                }
              </p>
              <Link
                target={tour === 2 && (admin || owner) ? "_blank" : undefined}
                rel="noopener noreferrer"
                href={["/admin", "/join", "/watch"][tour]}
                className="tour-go"
              >
                {["Open admin desk", "Join as owner", "Join as viewer"][tour]} <ChevronRight size={16} />
              </Link>
            </div>
            <div className="sample" aria-label="Room preview">
              <div className="flex items-center justify-between">
                <div className="eyebrow">{active ? a.auctionStatus : "Room preview"}</div>
                <Timer size={18} />
              </div>
              <h3>{active ? p?.name : a.settings.name}</h3>
              <div className="flex gap-5 flex-wrap">
                {[
                  [
                    active ? "Time left" : "Bid timer",
                    (active ? a.timer : a.settings.defaultTimerSeconds) + "s",
                  ],
                  [
                    active ? (a.highestBid ? "Highest bid" : "Base price") : "Team purse",
                    formatPKR(
                      active ? (a.highestBid?.amount ?? p?.basePrice ?? 0) : a.settings.totalPursePerTeam,
                    ),
                  ],
                  ["Squad limit", a.settings.maxSquadSize],
                ].map(([key, v]) => (
                  <div key={key}>
                    <small>{key}</small>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <div className="mt-5 border-t border-white/20 pt-3 text-sm">
                {
                  [
                    "Admin · Start, pause and settle",
                    "Owner · Bid, skip or withdraw",
                    "Viewer · Read only",
                  ][tour]
                }
              </div>
            </div>
          </div>
        </section>
        <section id="features" className="home-section">
          <div className="kicker">Features</div>
          <h2>What’s in the room</h2>
          <ul className="features">
            {features.map(([Icon, title, body]) => (
              <li key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{body}</p>
              </li>
            ))}
          </ul>
        </section>
        <footer className="home-nav">
          <Brand />
          <div className="mr-auto text-xs">Independent mock auction · All prices in PKR</div>
          <Link href={hostURL}>{host}</Link>
          <Link href="/join">Owner</Link>
          <a target={admin || owner ? "_blank" : undefined} rel="noopener noreferrer" href="/watch">
            Viewer
          </a>
        </footer>
      </div>
    </main>
  );
}

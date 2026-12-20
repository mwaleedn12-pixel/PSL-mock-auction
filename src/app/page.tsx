"use client";
import Link from "next/link";
import { useState } from "react";
import { useAuction } from "@/context/AuctionContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { Brand } from "@/components/Navbar";
import { ArrowUpRight, Eye, Gavel, Shield } from "lucide-react";
import { FranchiseLogo } from "@/components/FranchiseLogo";

export default function Home() {
  const { franchises, auctionStatus, settings, role, activeFranchise, players } = useAuction();
  const [watch, setWatch] = useState(false),
    [code, setCode] = useState(""),
    [error, setError] = useState("");
  return (
    <main
      className="min-h-screen bg-[#06272e] text-white relative overflow-hidden"
      style={{ backgroundImage: "radial-gradient(ellipse at 84% 25%, #0b5c54, transparent 47%)" }}
    >
      <div className="max-w-6xl mx-auto px-5 md:px-10 pb-12">
        <header className="flex justify-between items-center py-6 border-b border-white/15">
          <Brand />
          <span className="text-xs sm:text-sm font-semibold text-emerald-100 flex items-center gap-2">
            <i className="w-2 h-2 rounded-full bg-[#c5fa55]" />
            {isSupabaseConfigured() ? auctionStatus : "Local demo"}
          </span>
        </header>
        <section className="grid md:grid-cols-[1.1fr_1fr] items-center gap-4 py-10 md:py-14">
          <div className="relative z-10">
            <div className="eyebrow text-[#c5fa55]">{settings.season} &nbsp; / &nbsp; Mock auction</div>
            <h1 className="text-5xl sm:text-7xl lg:text-[86px] leading-[.99] tracking-[-.065em] font-black mt-5">
              Build your
              <br />
              <span className="text-[#c5fa55]">dream XI.</span>
            </h1>
            <p className="mt-6 text-teal-50/80 text-lg max-w-[390px]">
              Run the auction, bid for your franchise or follow every sale as it happens.
            </p>
            {role !== "spectator" && (
              <Link className="lime mt-5" href={role === "admin" ? "/admin" : "/auction"}>
                Resume {activeFranchise?.shortName || "admin"} session →
              </Link>
            )}
          </div>
          <div className="hidden md:block relative">
            <svg viewBox="0 0 520 370" className="w-full" aria-hidden="true">
              <defs>
                <radialGradient id="ball" cx=".3" cy=".2" r=".85">
                  <stop stopColor="#eeffa1" />
                  <stop offset=".45" stopColor="#bded3e" />
                  <stop offset=".8" stopColor="#78b31a" />
                  <stop offset="1" stopColor="#396c20" />
                </radialGradient>
                <linearGradient id="bat">
                  <stop stopColor="#ebb974" />
                  <stop offset=".22" stopColor="#fff2cf" />
                  <stop offset=".85" stopColor="#efcd9a" />
                  <stop offset="1" stopColor="#ac7949" />
                </linearGradient>
              </defs>
              {[100, 135, 170, 205, 240].map((r) => (
                <ellipse
                  key={r}
                  cx="270"
                  cy="195"
                  rx={r}
                  ry={r * 0.65}
                  transform="rotate(-23 270 195)"
                  fill="none"
                  stroke="#cefdb0"
                  strokeOpacity=".17"
                  strokeDasharray={r === 205 ? "5 5" : ""}
                />
              ))}
              <g transform="translate(223 175) rotate(37)">
                <rect x="-12" y="-197" width="24" height="137" rx="6" fill="#12363e" stroke="#4d8076" />
                {Array.from({ length: 20 }, (_, i) => (
                  <path key={i} d={`M-11 ${-190 + i * 5}l22 -4`} stroke="#81b6a5" strokeWidth="2" />
                ))}
                <path
                  d="M-12 -92L-42 -79Q-48 -76 -48 -60V176Q0 190 48 176V-60Q48 -76 42 -79L12 -92Z"
                  fill="url(#bat)"
                />
                <path
                  d="M-36 -74V168M-29 -77V169M-19 -84V170M-5 -82V172M7 -84V171M21 -79V170M32 -74V168"
                  stroke="#9a6326"
                  opacity=".19"
                />
                <path d="M-43 -52L0 -30L43 -52V18L0 47L-43 18Z" fill="#073037" />
                <path d="M-43 26L0 55L43 26V39L0 68L-43 39Z" fill="#6da821" />
                <path d="M-10 -4L0 -23L10 -4L28 -3L13 9L18 26L0 15L-18 26L-13 9L-28 -3Z" fill="#c5fa55" />
              </g>
              <g transform="translate(345 235) rotate(-20)">
                <circle r="92" fill="url(#ball)" />
                {[-11, -6, 0, 6, 11].map((y) => (
                  <path
                    key={y}
                    d={`M-91 ${y} Q-12 ${y + 65} 91 ${y}`}
                    fill="none"
                    stroke={y === 0 ? "#24452b" : "#fffbd5"}
                    strokeWidth={y === 0 ? 4 : 2.3}
                    strokeDasharray={y === 0 ? "" : "6 4"}
                  />
                ))}
              </g>
            </svg>
          </div>
        </section>
        <div className="grid sm:grid-cols-3 gap-4">
          {(
            [
              ["Admin", "Set the rules and run the room.", Gavel, "/admin"],
              ["Franchise owner", "Join your team and place bids.", Shield, "/join"],
              ["Viewer", "Watch live and explore squads.", Eye, "/auction"],
            ] as const
          ).map(([label, text, Icon, href], i) => (
            <Link
              key={href}
              href={href}
              onClick={(e) => {
                if (i === 2) {
                  e.preventDefault();
                  setWatch(true);
                }
              }}
              className="rounded-2xl border border-white/15 p-6 bg-white/[.065] hover:bg-white/15 transition group"
            >
              <div className="flex justify-between items-center text-[#c5fa55]">
                <Icon size={27} />
                <ArrowUpRight className="group-hover:translate-x-1 transition" size={21} />
              </div>
              <h2 className="font-bold tracking-tight text-xl mt-5">{label}</h2>
              <p className="text-teal-50/75 mt-1 text-sm">{text}</p>
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-9 justify-between">
          <div className="flex gap-2 flex-wrap">
            {franchises.map((f) => (
              <FranchiseLogo key={f.id} franchise={f} size={38} />
            ))}
          </div>
          <p className="text-teal-100/85 text-sm">
            {franchises.length} franchises &nbsp; · &nbsp; {players.length} players
          </p>
        </div>
      </div>
      {watch && (
        <div
          className="fixed inset-0 bg-black/60 z-20 grid place-items-center px-4 desk"
          onClick={() => setWatch(false)}
        >
          <form
            className="panel max-w-sm w-full space-y-4"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim().toUpperCase() !== settings.roomCode.toUpperCase())
                return setError("Check the viewer code.");
              location.assign("/auction?role=spectator&room=" + encodeURIComponent(settings.roomCode));
            }}
          >
            <h2>Watch the auction</h2>
            <p className="muted">
              Enter the code shared by your host.{" "}
              {isSupabaseConfigured() ? "" : "Demo code is " + settings.roomCode}
            </p>
            <input
              className="field"
              placeholder="Viewer code"
              aria-label="Viewer code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            {error && <p role="alert">{error}</p>}
            <button className="action">Watch live</button>{" "}
            <button type="button" className="quiet" onClick={() => setWatch(false)}>
              Cancel
            </button>
          </form>
        </div>
      )}
    </main>
  );
}

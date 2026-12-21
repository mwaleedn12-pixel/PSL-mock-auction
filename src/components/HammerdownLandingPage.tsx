import React from "react";
import type { Franchise } from "@/types/auction";
import { FranchiseLogo } from "@/components/FranchiseLogo";
import { HammerdownArtwork } from "@/components/HammerdownArtwork";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  ClipboardList,
  FileSpreadsheet,
  Gavel,
  Grid2X2,
  Mail,
  Pencil,
  ShieldCheck,
  Trophy,
  UserRound,
  UsersRound,
  Zap,
} from "lucide-react";

type HammerdownLandingPageProps = {
  franchises: Franchise[];
  onSignIn: () => void;
  onSignUp: () => void;
  onJoinTeam: () => void;
  onWatchLive: () => void;
};

const howItWorks = [
  { icon: UserRound, title: "Sign up free", text: "Create your account, then start an auction with the HBL PSL teams." },
  { icon: ClipboardList, title: "Set it up", text: "Add players, set base prices, squad rules and retentions. The setup guide shows every step." },
  { icon: UsersRound, title: "Invite owners", text: "One owner per team, invited with a team code. They see the players, rules and their squad before the start." },
  { icon: Gavel, title: "Go live", text: "Put the room on the big screen while owners bid from their phones. Every bid and sale updates live." },
];

const features = [
  { icon: ShieldCheck, title: "Automatic sold / unsold", text: "A countdown after every bid closes the player as sold or unsold." },
  { icon: Zap, title: "Player openings", text: "Choose the highest price first, a random pick, or bring unsold players back." },
  { icon: FileSpreadsheet, title: "Player catalogues", text: "A whole league’s players, with their details, in one place." },
  { icon: BadgeCheck, title: "Retentions and direct signings", text: "Signed before the auction, with each team’s budget updated." },
  { icon: BarChart3, title: "Bids from any phone", text: "Every bid, sale and purse update live on every screen." },
  { icon: Grid2X2, title: "Made for the big screen", text: "A full screen with team colours and sound, ready to share." },
  { icon: Pencil, title: "Playing XIs and squads", text: "Owners pick their XI and download their squad as a picture." },
  { icon: Trophy, title: "Results", text: "Every sale and squad at the end, with downloadable reports." },
];

const reviews = [
  { initial: "S", name: "SAIM", stars: "★★★★☆", text: "Very good playing with your friends, having a nice time. Could improve even more." },
  { initial: "M", name: "MUHAMMAD", stars: "★★★★★", text: "A fun way to run a live league auction with friends." },
  { initial: "A", name: "ATSEN", stars: "★★★★★", text: "Would appreciate a bigger player catalogue and not having to make the draft order manually." },
];

function HammerdownBrand({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`inline-flex items-center ${compact ? "gap-2" : "gap-2.5"}`}>
      <span className={`${compact ? "h-8 w-8" : "h-10 w-10"} relative grid place-items-center rounded-xl bg-[#adc8ff] shadow-[0_8px_24px_rgba(73,111,190,.2)]`}>
        <svg viewBox="0 0 32 32" className="h-[78%] w-[78%]" aria-hidden="true">
          <g transform="rotate(-36 16 16)" fill="#101a31">
            <rect x="10" y="4" width="12" height="9" rx="2.2" />
            <rect x="14.2" y="12" width="3.6" height="16" rx="1.8" />
          </g>
          <text x="16" y="12" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#adc8ff">H</text>
        </svg>
      </span>
      <span className={`${compact ? "text-lg" : "text-xl"} tracking-tight text-white`}><strong className="font-black">Hammer</strong><span className="font-medium text-[#adc8ff]">down</span></span>
    </span>
  );
}

export function HammerdownLandingPage({ franchises, onSignIn, onSignUp, onJoinTeam, onWatchLive }: HammerdownLandingPageProps) {
  return (
    <div className="hammerdown-site min-h-screen bg-[#080b14] text-[#f5f7ff]">
      <header className="relative z-10 mx-auto flex max-w-[1390px] items-center justify-between border-b border-white/[0.08] px-5 py-4 sm:px-8 lg:px-10">
        <a href="#top" aria-label="Hammerdown home"><HammerdownBrand /></a>
        <nav className="flex items-center gap-2 sm:gap-5" aria-label="Main navigation">
          <a href="#contact" className="hidden text-xs font-semibold text-[#aab5d0] transition hover:text-white sm:inline">Contact us</a>
          <button onClick={onWatchLive} className="hidden text-xs font-semibold text-[#aab5d0] transition hover:text-white md:inline">Watch live</button>
          <button onClick={onSignIn} className="rounded-lg px-3 py-2 text-xs font-bold text-[#d6deef] transition hover:bg-white/[0.06]">Sign in</button>
          <button onClick={onSignUp} className="inline-flex items-center gap-2 rounded-xl bg-[#adc8ff] px-3.5 py-2.5 text-xs font-black text-[#101a31] shadow-lg shadow-blue-400/10 transition hover:bg-[#c2d5ff] sm:px-4">Sign up free <ArrowRight className="h-3.5 w-3.5" /></button>
        </nav>
      </header>

      <main id="top">
        <section className="mx-auto grid max-w-[1140px] items-center gap-2 px-5 pb-12 pt-12 sm:px-8 md:pt-16 lg:grid-cols-[0.92fr_1.08fr] lg:gap-5 lg:px-10 lg:pb-16 lg:pt-12">
          <div className="relative z-[1] max-w-[510px]">
            <div className="mb-4 flex items-center gap-3 text-[9px] font-black uppercase tracking-[0.25em] text-[#a5b3d0]"><span className="h-px w-5 bg-[#adbdff]" /> The cricket auction platform</div>
            <h1 className="max-w-[530px] text-[clamp(2.9rem,6vw,5.2rem)] font-semibold leading-[0.99] tracking-[-0.065em] text-[#f4f6ff]">Your league’s player auction, <span className="bg-gradient-to-r from-[#a9c7ff] via-[#c2b7ff] to-[#ff9b8f] bg-clip-text text-transparent">live.</span></h1>
            <p className="mt-5 max-w-[390px] text-[15px] leading-7 text-[#9ca9c5]">Bring in the players, hand each team to its owner, and run the room on the big screen while owners bid from their phones.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button onClick={onSignUp} className="inline-flex items-center gap-3 rounded-xl bg-[#adc8ff] px-5 py-3.5 text-xs font-black text-[#101a31] shadow-[0_10px_35px_rgba(116,154,234,.2)] transition hover:-translate-y-0.5 hover:bg-[#c4d7ff]">Sign up free <ArrowRight className="h-4 w-4" /></button>
              <button onClick={onJoinTeam} className="inline-flex items-center gap-3 rounded-xl border border-[#415170] bg-[#111827]/70 px-5 py-3.5 text-xs font-bold text-[#e1e8f7] transition hover:border-[#adc8ff] hover:bg-[#172239]">Join as team owner <ArrowRight className="h-4 w-4" /></button>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] font-semibold text-[#8f9db9]">
              <span className="inline-flex items-center gap-1.5"><span className="text-[#77d2a0]">✓</span> Free to use</span>
              <span className="inline-flex items-center gap-1.5"><span className="text-[#77d2a0]">✓</span> Built for the HBL PSL</span>
              <span className="inline-flex items-center gap-1.5"><span className="text-[#77d2a0]">✓</span> Any phone, live</span>
            </div>
            <button onClick={onWatchLive} className="mt-5 inline-flex items-center gap-2 text-[11px] font-bold text-[#adbeea] transition hover:text-white">Spectators can watch the live auction <ArrowRight className="h-3.5 w-3.5" /></button>
          </div>
          <div className="-my-3 sm:-my-8 lg:-mr-4 lg:my-0"><HammerdownArtwork /></div>
        </section>

        <section className="mx-auto grid max-w-[1140px] items-center gap-7 px-5 pb-16 sm:px-8 md:grid-cols-[0.8fr_1.2fr] lg:px-10">
          <div>
            <div className="mb-3 grid h-12 w-12 place-items-center rounded-xl border border-[#415170] bg-[#111a2b] text-[#dce6ff]"><Trophy className="h-5 w-5" /></div>
            <h2 className="text-2xl font-semibold tracking-tight text-white">Built for the HBL PSL</h2>
            <p className="mt-2 max-w-sm text-xs leading-5 text-[#929fbb]">All eight teams with their crests and colours, ready in every auction. More leagues are on the way.</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {franchises.map((franchise) => (
              <div key={franchise.id} className="group flex min-h-[91px] flex-col items-center justify-center rounded-2xl border bg-gradient-to-br from-white/[0.055] to-white/[0.015] px-2 py-3 text-center transition hover:-translate-y-0.5 hover:bg-white/[0.08]" style={{ borderColor: `${franchise.primaryColor}75`, boxShadow: `inset 0 0 22px ${franchise.primaryColor}0d` }}>
                <FranchiseLogo franchise={franchise} size={42} className="mb-1 rounded-full ring-1 ring-white/10 transition group-hover:scale-105" />
                <span className="text-[10px] font-semibold text-[#d8e0f2]">{franchise.name}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-white/[0.07] bg-[#0b101b]/80 py-14 sm:py-16">
          <div className="mx-auto max-w-[1140px] px-5 sm:px-8 lg:px-10">
            <h2 className="mb-5 text-2xl font-semibold tracking-tight text-white">How it works</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {howItWorks.map(({ icon: Icon, title, text }, index) => (
                <article key={title} className="relative min-h-[165px] rounded-2xl border border-[#293650] bg-gradient-to-br from-[#151e30] to-[#101725] p-4 shadow-[0_12px_30px_rgba(0,0,0,.12)]">
                  <span className="absolute right-4 top-2 text-3xl font-black tracking-tight text-[#dbe4ff]/[0.08]">0{index + 1}</span>
                  <div className="mb-3 grid h-9 w-9 place-items-center rounded-xl border border-[#41557c] bg-[#1b2a47] text-[#b9ceff]"><Icon className="h-4 w-4" /></div>
                  <h3 className="text-sm font-bold text-white">{title}</h3>
                  <p className="mt-1.5 text-[11px] leading-[1.55] text-[#9ba8c2]">{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1140px] px-5 py-14 sm:px-8 lg:px-10">
          <div className="mb-4 flex items-center gap-2"><h2 className="text-2xl font-semibold tracking-tight text-white">The room</h2><span className="rounded-full border border-[#526da7] bg-[#203459] px-2.5 py-1 text-[8px] font-black uppercase tracking-[0.16em] text-[#c5d5ff]">Sample</span></div>
          <div className="overflow-hidden rounded-[22px] border border-[#385076] bg-[#080d16] p-2 shadow-[0_26px_70px_rgba(0,0,0,.35)] sm:p-3">
            <div className="grid min-h-[300px] grid-cols-1 gap-2 rounded-2xl border border-[#202d42] bg-[radial-gradient(ellipse_at_50%_42%,#1b362d_0%,#0d1918_40%,#080c14_85%)] p-3 sm:grid-cols-[0.73fr_1.7fr_0.85fr] sm:p-4">
              <div className="hidden flex-col gap-2 sm:flex">
                {franchises.slice(0, 3).map((franchise, index) => <div key={franchise.id} className="rounded-xl border p-2.5" style={{ borderColor: `${franchise.primaryColor}55`, background: `linear-gradient(130deg, ${franchise.primaryColor}18, #0b111b 72%)` }}><div className="flex items-center gap-2"><FranchiseLogo franchise={franchise} size={25} className="rounded-full" /><span className="truncate text-[9px] font-bold text-white">{franchise.name}</span></div><p className="mt-2 text-[8px] uppercase tracking-widest text-[#8795af]">Purse left</p><strong className="text-sm text-[#dce6ff]">PKR 140 Cr</strong></div>)}
              </div>
              <div className="relative flex min-h-[275px] items-center justify-center overflow-hidden rounded-xl border border-[#31533f] bg-[radial-gradient(ellipse_at_center,rgba(48,118,70,.34),rgba(9,20,17,.92)_72%)] p-4">
                <div className="absolute left-3 top-3 text-[8px] font-black uppercase tracking-[0.15em] text-[#a7d1a5]">● On the block · sample player</div>
                <div className="grid w-full max-w-[470px] items-center gap-3 sm:grid-cols-[0.8fr_1fr]">
                  <div className="relative mx-auto h-48 w-36 overflow-hidden rounded-xl border border-[#a6c0e8]/40 bg-[#131f35] shadow-xl">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/images/players/p1.jpg" alt="Babar Azam" className="h-full w-full object-cover object-top" />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#080d14] to-transparent px-2 pb-2 pt-8"><strong className="text-[11px] text-white">BABAR AZAM</strong><p className="text-[8px] text-[#b7c4dc]">Pakistan · Right-hand bat</p></div>
                  </div>
                  <div><span className="rounded-full border border-[#8fc89e]/25 bg-[#245434]/35 px-2 py-1 text-[8px] font-black uppercase tracking-widest text-[#9ad8a2]">Platinum · Batter</span><p className="mt-4 text-[9px] font-black uppercase tracking-[0.2em] text-[#95c69e]">Base price</p><p className="mt-1 text-2xl font-black tracking-tight text-white">PKR 4.2 Cr</p><p className="mt-2 text-[9px] leading-4 text-[#94a28f]">Live bids update for every owner and spectator.</p><div className="mt-4 inline-flex rounded-lg border border-[#a9d966]/45 bg-[#a9d966]/10 px-3 py-2 text-[9px] font-black text-[#cafa8a]">LIVE AUCTION DISPLAY</div></div>
                </div>
              </div>
              <div className="hidden flex-col justify-center rounded-xl border border-[#b7a351]/40 bg-gradient-to-br from-[#302919] to-[#11120e] p-4 text-center sm:flex"><span className="text-[8px] font-black uppercase tracking-[0.2em] text-[#dac86e]">Current bid</span><strong className="mt-2 text-2xl font-black text-white">PKR 5.7 Cr</strong><div className="mx-auto my-3 grid h-14 w-14 place-items-center rounded-full border border-[#a8d958]/70 bg-[#b7e96d]/15"><Gavel className="h-6 w-6 text-[#c9f47d]" /></div><span className="text-[9px] font-bold text-[#d6cf9a]">LAHORE QALANDARS</span><span className="mt-2 text-[8px] text-[#8f957b]">Live bid sample</span></div>
            </div>
          </div>
        </section>

        <section className="border-y border-white/[0.07] bg-[#0b101b]/80 py-14 sm:py-16">
          <div className="mx-auto max-w-[1140px] px-5 sm:px-8 lg:px-10">
            <h2 className="mb-5 text-lg font-semibold tracking-tight text-white">What you get</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {features.map(({ icon: Icon, title, text }) => <article key={title} className="min-h-[114px] rounded-2xl border border-[#293650] bg-[#121a29] p-3.5 transition hover:border-[#475d88] hover:bg-[#151f31]"><div className="mb-2 grid h-7 w-7 place-items-center rounded-lg border border-[#345844] bg-[#152b25] text-[#8ce0ac]"><Icon className="h-3.5 w-3.5" /></div><h3 className="text-[11px] font-bold text-white">{title}</h3><p className="mt-1 text-[9px] leading-[1.5] text-[#9aa7c1]">{text}</p></article>)}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1140px] px-5 py-14 sm:px-8 lg:px-10">
          <h2 className="mb-4 text-xl font-semibold tracking-tight text-white">Featured reviews</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {reviews.map((review) => <article key={review.name} className="rounded-2xl border border-[#293650] bg-[#111827] p-4"><div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-full bg-[#202a3b] text-[10px] font-black text-[#c8d6fb]">{review.initial}</span><span className="text-[9px] font-black tracking-wide text-white">{review.name}</span></div><div className="mt-2 text-[11px] tracking-[0.14em] text-[#eeb95c]">{review.stars}</div><p className="mt-2 text-[10px] leading-4 text-[#a7b2c8]">{review.text}</p></article>)}
          </div>
          <button onClick={onSignUp} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#34425d] bg-[#111827] px-3 py-2 text-[10px] font-bold text-[#d5def1] transition hover:border-[#adc8ff]">Start your auction <ArrowRight className="h-3 w-3" /></button>
        </section>

        <section id="contact" className="border-t border-white/[0.07] bg-[#0b101b]/70 py-12">
          <div className="mx-auto max-w-[1140px] px-5 sm:px-8 lg:px-10">
            <h2 className="text-2xl font-semibold tracking-tight text-white">Contact us</h2>
            <p className="mt-2 text-xs text-[#98a5c0]">Questions, or help with your auction? Reach the platform administrator.</p>
            <span className="mt-4 inline-flex rounded-full border border-[#3b5280] bg-[#15213a] px-2.5 py-1 text-[8px] font-black uppercase tracking-[0.15em] text-[#b8ccff]">Platform administrator</span>
            <div className="mt-3 max-w-[520px] rounded-2xl border border-[#293650] bg-[#111827] p-4">
              <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl border border-[#364d7b] bg-[#182440] text-[#b7ccff]"><Mail className="h-4 w-4" /></span><span><span className="block text-[8px] font-bold uppercase tracking-[0.18em] text-[#8393b3]">Email</span><span className="mt-1 block text-xs font-semibold text-[#b7c4df]">Email address will be added soon</span></span><ArrowRight className="ml-auto h-4 w-4 text-[#9eb8f4]" /></div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.08] px-5 py-5 text-[9px] text-[#71809c] sm:px-8 lg:px-10">
        <div className="mx-auto flex max-w-[1390px] flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-4"><span>© 2026 Hammerdown</span><a href="#contact" className="hover:text-white">Contact</a><button onClick={onSignIn} className="hover:text-white">Sign in</button></div><span>HBL PSL team names and logos belong to their owners.</span></div>
      </footer>
    </div>
  );
}

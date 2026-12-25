import { palette } from "@/data/initialFranchises";
import type { CSSProperties } from "react";
import { ArrowRight, BookCopy, Check, FileKey, FileSpreadsheet, Gavel, LayoutGrid, Mail, Pencil, Signal, Trophy, UserRound, UsersRound, Zap, type LucideIcon } from "lucide-react";
import type { Franchise } from "@/types/auction";
import { HammerdownArtwork } from "./HammerdownArtwork";
import { InfoLink, Reviews } from "./HammerdownFrame";
import { Tilt, useReveals } from "./HammerdownMotion";

type LandingProps = {
  franchises: Franchise[];
  onSignUp: () => void;
  onJoinTeam: () => void;
  onWatchLive: () => void;
};

const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "support.hammerdown@gmail.com";
const crestColors = Object.entries(palette).map(([id, [color]]) => [id, color]);

type Item = [LucideIcon, string, string];
const steps: Item[] = [
  [UserRound, "Sign up free", "Start a PSL mock auction."],
  [FileSpreadsheet, "Set it up", "Players from a catalogue with their photos, or from Excel. Base prices, squad rules and retentions. The setup guide shows every step."],
  [UsersRound, "Invite owners", "One owner per team, invited by private link. They see the players, the rules and their squad before the start."],
  [Gavel, "Go live", "The room on the big screen, owners bidding from their phones, every bid, sale and purse updates for everyone at once."],
];
const features: Item[] = [
  [Gavel, "Automatic Sold/Unsold", "Each bid resets the clock. The auctioneer can let the timer close the lot."],
  [Zap, "Player openings", "By category, highest price first or at random, with an unsold round at the end."],
  [BookCopy, "Player catalogues", "A whole league’s players with their photos, in one go."],
  [FileKey, "Retentions and direct signings", "Signed before the auction, within each team’s budget."],
  [Signal, "Bids from any phone", "Every bid, sale and purse live on every screen."],
  [LayoutGrid, "Made for the big screen", "Full screen with team colours and sound, ready to share."],
  [Pencil, "Playing XIs and squads", "Owners pick their XI and download their squad as a picture."],
  [Trophy, "Results", "Every sale and squad at the end, with a CSV download."],
];

function Highlights({ items, numbered = false }: { items: Item[]; numbered?: boolean }) {
  return (
    <ul className={numbered ? "hd-grid hd-steps" : "hd-grid hd-features"}>
      {items.map(([Icon, title, detail], i) => (
        <li key={title} data-reveal={numbered ? i * 100 : i % 4 * 60}>
          <article>
            {numbered && <span className="hd-number">0{i + 1}</span>}
            <span className="hd-icon"><Icon size={numbered ? 21 : 18} strokeWidth={1.6} /></span>
            <h3>{title}</h3>
            <p>{detail}</p>
          </article>
        </li>
      ))}
    </ul>
  );
}

function EmailCard() {
  const card = (
    <>
      <span className="hd-icon"><Mail size={20} /></span>
      <span><small>EMAIL</small><strong>{contactEmail || "Email address will be added soon"}</strong></span>
      <ArrowRight size={17} />
    </>
  );
  return contactEmail
    ? <a className="hd-email" href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(contactEmail)}`} target="_blank" rel="noopener noreferrer">{card}</a>
    : <div className="hd-email">{card}</div>;
}

export function HammerdownLandingPage({ franchises, onSignUp, onJoinTeam, onWatchLive }: LandingProps) {
  const main = useReveals();
  return (
    <main className="hd-content" ref={main}>
      <section className="hd-hero">
        <div className="hd-copy">
          <span className="hd-eyebrow">The Power of the Bid.</span>
          <h1>Outsmart. Outbid. <span>Outplay.</span></h1>
          <p>Bring in the players, hand each team to its owner, and run the room on the big screen while owners bid from their phones.</p>
          <button className="hd-cta" onClick={onSignUp}>Sign up free <ArrowRight size={17} /></button>
          <ul className="hd-promises">
            <li><Check size={15} /> Free to use</li>
            <li><button onClick={onJoinTeam} title="Join as team owner"><Check size={15} /> PSL live · IPL coming soon</button></li>
            <li><button onClick={onWatchLive} title="Watch live as spectator"><Check size={15} /> Any phone, live</button></li>
          </ul>
        </div>
        <div className="hd-hero-art"><HammerdownArtwork /></div>
      </section>

      <section className="hd-league">
        <div data-reveal="0">
          <span className="hd-plate"><img src="/hammerdown/psl.png" alt="HBL PSL" /></span>
          <span className="hd-eyebrow">Own the Game.</span><h2>Pick your league</h2>
          <p>All eight teams with their crests and colours, ready in every auction. More leagues are on the way.</p>
        </div>
        <ul className="hd-crests">
          {crestColors.map(([id, color], i) => {
            const team = franchises.find(franchise => franchise.id === id);
            if (!team) return null;
            const name = id === "hhk" ? "Hyderabad Kingsmen" : team.name;
            return (
              <li key={id} style={{ "--team": color } as CSSProperties} data-reveal={i * 50}>
                <button onClick={onJoinTeam} title="Join as team owner" aria-label={name + " — join as team owner"}>
                  <span><img src={"/team-logos/" + id + ".png"} alt="" /></span>{name}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="hd-how">
        <span className="hd-eyebrow">Built by Bids.</span><h2>How it works</h2>
        <Highlights items={steps} numbered />
      </section>
      <section className="hd-room">
        <span className="hd-eyebrow">Let the Hammer Decide.</span><h2>The room <span className="hd-chip">Sample</span></h2>
        <div data-reveal="0">
          <Tilt room>
            <button onClick={onWatchLive} aria-label="Watch live as spectator" title="Watch live as spectator">
              <img width="2304" height="1584" loading="lazy" src="/hammerdown/room.webp" alt="Auction room featuring Babar Azam and a Peshawar Zalmi bid" />
              <img width="780" height="1560" loading="lazy" src="/hammerdown/phone.webp" alt="Mobile bidding view" />
            </button>
          </Tilt>
        </div>
      </section>
      <section className="hd-benefits">
        <span className="hd-eyebrow">Bid Beyond Limits.</span><h2>What you get</h2>
        <Highlights items={features} />
      </section>
      <section className="hd-feedback">
        <span className="hd-eyebrow">Every Bid. Every Battle.</span><h2>Latest reviews</h2>
        <Reviews />
        <InfoLink type="Reviews">See all reviews <ArrowRight size={14} /></InfoLink>
      </section>
      <section id="contact" className="hd-contact">
        <span className="hd-eyebrow">Outsmart. Outbid. Outplay.</span><h2 tabIndex={-1} id="contact-title">Contact us</h2>
        <p>Questions, or help with your auction? Reach the platform administrator.</p>
        <span className="hd-chip">Platform administrator</span>
        <EmailCard />
      </section>
    </main>
  );
}

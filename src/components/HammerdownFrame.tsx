import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Asterisk, Moon, Sun, X } from "lucide-react";
import "./hammerdown.css";

type FrameProps = {
  children: ReactNode;
  home: boolean;
  onBack: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
};

export function usePreference(key: string, initial: boolean) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) setValue(saved === "true");
    } catch { /* Storage may be disabled. */ }
  }, [key]);
  return [value, (next: boolean) => {
    setValue(next);
    try { localStorage.setItem(key, String(next)); } catch { /* Keep this session's choice. */ }
  }] as const;
}

export function Brand({ onBack }: Pick<FrameProps, "onBack">) {
  return (
    <button className="hd-brand" onClick={onBack} aria-label="Hammerdown home">
      <svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">
        <rect width="34" height="34" rx="9" fill="currentColor" />
        <g transform="translate(5 5) skewX(-14)" fill="var(--brand-ink)">
          <path d="M7 2H19Q21 2 21 4V7H7Q5 7 5 5V4Q5 2 7 2ZM7 7H12V19L9 22H7ZM11 11H21V15H11ZM19 7H24V22H19Z" />
        </g>
      </svg>
      <span><strong>Hammer</strong>down</span>
    </button>
  );
}

export function InfoLink({ type, children }: { type: "Privacy" | "Terms" | "Reviews"; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="hd-info" onClick={() => dialog.current?.showModal()}>{children}</button>
      <dialog ref={dialog} className="hd-dialog" aria-label={type}>
        <button type="button" className="hd-close" aria-label="Close" onClick={() => dialog.current?.close()}><X size={18} /></button>
        <h2>{type === "Terms" ? "Terms of use" : type === "Privacy" ? "Privacy policy" : "Reviews"}</h2>
        {type === "Terms" && <p>Hammerdown is a mock cricket auction. Bids use a virtual team budget. Keep your account and invitation code private and follow the rules set by your auctioneer.</p>}
        {type === "Privacy" && <p>Hammerdown uses your email and name for your account. An optional WhatsApp number is saved to your profile if provided. Names, bids and squads appear in the auction room. This browser remembers your theme and motion settings.</p>}
        {type === "Reviews" && <Reviews />}
      </dialog>
    </>
  );
}

// Sample review cards shown in the supplied layout.
export function Reviews() {
  return (
    <div className="hd-reviews">
      {[
        ["SAIM", "★★★★☆", "Very good playing with ur friends having nice time but could improve even more great who make this"],
        ["MUHAMMAD", "★★★★★", ""],
        ["Atsen", "★★★★★", "would appreciate a bigger player catalogue and that i dont have to make draft order manually"],
      ].map(([name, stars, message]) => (
        <article key={name}>
          <strong><span>{name[0]}</span>{name}</strong>
          <div>{stars}</div>
          {message && <p>{message}</p>}
        </article>
      ))}
    </div>
  );
}

export function useMotionPreference() {
  const [motion, setMotion] = usePreference("hammerdown.motion", true);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return { moving: motion && !reduced, reduced, toggleMotion: () => setMotion(!motion) };
}

export function HammerdownFrame({ children, home, onBack, onSignIn, onSignUp }: FrameProps) {
  const [bright, setBright] = usePreference("hammerdown.bright", false);
  const { moving, reduced, toggleMotion } = useMotionPreference();
  const motionControl = (
    <button type="button" className="hd-motion" aria-pressed={moving} disabled={reduced}
      aria-label={reduced ? "Motion disabled by device settings" : "Motion"} onClick={toggleMotion}>
      <Asterisk size={17} strokeWidth={1.5} /><span>Motion {moving ? "on" : "off"}</span>
    </button>
  );
  return (
    <div className={home ? "hd hd-home" : "hd hd-auth"} data-theme={bright ? "bright" : "dark"} data-motion={moving ? "on" : "off"}>
      <header className="hd-header">
        <Brand onBack={onBack} />
        <nav aria-label="Main navigation">
          {!home && <span className="hd-header-label">THE CRICKET AUCTION PLATFORM</span>}
          <div role="group" aria-label="Appearance" className="hd-theme">
            <button type="button" aria-label="Dark" aria-pressed={!bright} onClick={() => setBright(false)}><Moon size={14} /><span>Dark</span></button>
            <button type="button" aria-label="Bright" aria-pressed={bright} onClick={() => setBright(true)}><Sun size={14} /><span>Bright</span></button>
          </div>
          {home ? (
            <>
              <a className="hd-nav-link hd-contact-link" href="#contact" onClick={e => {
                e.preventDefault();
                document.getElementById("contact")?.scrollIntoView({ behavior: moving ? "smooth" : "instant" });
                document.getElementById("contact-title")?.focus({ preventScroll: true });
              }}>Contact us</a>
              <button className="hd-nav-link" onClick={onSignIn}>Sign in</button>
              <button className="hd-cta" onClick={onSignUp}>Sign up free <ArrowRight size={16} /></button>
            </>
          ) : motionControl}
        </nav>
      </header>
      {children}
      <footer className="hd-footer">
        <div>
          <span>© {new Date().getFullYear()} Hammerdown</span>
          {home && <nav aria-label="Footer">
            <InfoLink type="Privacy">Privacy</InfoLink>
            <InfoLink type="Terms">Terms</InfoLink>
            <a href="#contact">Contact</a><button onClick={onSignIn}>Sign in</button>
          </nav>}
          {home ? motionControl : <small>THE GAME STARTS WITH YOU.</small>}
        </div>
        {home && <p>HBL PSL and its team names and logos belong to their owners. Hammerdown is independent and not affiliated with the PCB or the HBL PSL.</p>}
      </footer>
    </div>
  );
}

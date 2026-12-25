import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Asterisk, Moon, Sun, X } from "lucide-react";
import { stadiumSurface } from "@/lib/stadiumSurface";
import "./hammerdown.css";
import { SurfaceMotion } from "./SurfaceMotion";
import { getSupabase } from "@/lib/supabase";

type FrameProps = {
  children: ReactNode;
  home: boolean;
  onBack?: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
};

export function usePreference(key: string, initial: boolean) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) setValue(saved === "true");
    } catch {
      /* Storage may be disabled. */
    }
    const handle = (e: Event) => setValue((e as CustomEvent<boolean>).detail);
    window.addEventListener(key, handle);
    return () => window.removeEventListener(key, handle);
  }, [key]);
  return [
    value,
    (next: boolean) => {
      setValue(next);
      window.dispatchEvent(new CustomEvent(key, { detail: next }));
      try {
        localStorage.setItem(key, String(next));
      } catch {
        /* Keep this session's choice. */
      }
    },
  ] as const;
}

export function Brand({ onBack }: Pick<FrameProps, "onBack">) {
  const Tag = onBack ? "button" : "span";
  return (
    <Tag className="hd-brand" onClick={onBack} aria-label={onBack ? "Hammerdown home" : undefined}>
      <svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">
        <defs>
          <linearGradient id="steel" x1="0" x2="0.8" y1="0" y2="1">
            <stop stopColor="#f2f8ff" />
            <stop offset=".46" stopColor="#b3d1ff" />
            <stop offset="1" stopColor="#7398e4" />
          </linearGradient>
        </defs>
        <rect
          x=".5"
          y=".5"
          width="33"
          height="33"
          rx="9"
          fill="url(#steel)"
          stroke="#d7e7ff"
        />
        <g transform="skewX(-12) translate(4 0)">
          <path d="M7 7h7v7h6V7h7v21h-7v-8h-6v8H7z" fill="#e1f2ff" />
          <path d="M7 6h7v7h6V6h7v21h-7v-8h-6v8H7z" fill="#102446" />
          <path
            d="M7 6h7l-2 2H9v17l-2 2zm13 0h7l-2 2h-3v7H12l2-2h6z"
            fill="#48689c"
          />
        </g>
      </svg>
      <span>
        <strong>Hammer</strong>down
      </span>
    </Tag>
  );
}

export function InfoLink({
  type,
  children,
}: {
  type: "Privacy" | "Terms" | "Reviews";
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="hd-info"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        {children}
      </button>
      <dialog ref={dialog} onClose={() => setOpen(false)} className="hd-dialog" aria-label={type}>
        <button
          type="button"
          className="hd-close"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X size={18} />
        </button>
        <h2>
          {type === "Terms"
            ? "Terms of use"
            : type === "Privacy"
              ? "Privacy policy"
              : "Reviews"}
        </h2>
        {type === "Terms" && (
          <p>
            Hammerdown is a mock cricket auction. Bids use a virtual team
            budget. Keep your account and invitation code private and follow the
            rules set by your auctioneer.
          </p>
        )}
        {type === "Privacy" && (
          <p>
            Hammerdown uses your email and name for your account. An optional
            WhatsApp number is saved to your profile if provided. Names, bids
            and squads appear in the auction room. This browser remembers your
            theme and motion settings.
          </p>
        )}
        {type === "Reviews" && open && <Reviews all />}
      </dialog>
    </>
  );
}

export function Reviews({ all = false }: { all?: boolean }) {
  const [items, set] = useState<{ name: string; rating: number; body: string }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);
  const size = all ? 12 : 3;
  const [more, setMore] = useState(false);
  useEffect(() => {
    const db = getSupabase();
    if (!db) {
      setFailed(true);
      return;
    }
    let version = 0;
    async function refresh() {
      if (!db || document.hidden) return;
      const current = ++version;
      const { data, error } = await db.rpc("psl_featured_reviews")
        .range(page * size, (page + 1) * size - (all ? 0 : 1));
      if (current !== version) return;
      setFailed(!!error);
      if (!error && data) {
        setMore(data.length > size);
        set(data.slice(0, size));
      }
    }
    void refresh();
    const channel = "BroadcastChannel" in window ? new BroadcastChannel("hammerdown-reviews") : null;
    if (channel) channel.onmessage = refresh;
    // Refresh open homepages on other devices without exposing review tables.
    const timer = window.setInterval(refresh, 20000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      version++;
      channel?.close();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [page, size, all]);
  if (failed && !items?.length) return <p>Reviews are temporarily unavailable.</p>;
  if (!items) return <p role="status">Loading reviews…</p>;
  if (!items.length && !page)
    return <p>Choose Write a review in your auction room account menu to share your experience.</p>;
  return (
    <>
      <div className="hd-reviews">
        {items.map(({ name, rating, body }, i) => (
          <article key={i}>
            <strong><span>{name[0]}</span>{name}</strong>
            <div aria-label={rating + " out of 5 stars"}>{"★".repeat(rating) + "☆".repeat(5 - rating)}</div>
            {body && <p>{body}</p>}
          </article>
        ))}
      </div>
      {all && (page > 0 || more) && (
        <nav aria-label="Review pages">
          <button className="hd-info" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
          <span> Page {page + 1} </span>
          <button className="hd-info" disabled={!more} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
    </>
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
  return {
    moving: motion && !reduced,
    reduced,
    toggleMotion: () => setMotion(!motion),
  };
}

export function HammerdownFrame({
  children,
  home,
  onBack,
  onSignIn,
  onSignUp,
}: FrameProps) {
  const [bright, setBright] = usePreference("hammerdown.bright", false);
  const { moving, reduced, toggleMotion } = useMotionPreference();
  const motionControl = (
    <button
      type="button"
      className="hd-motion"
      aria-pressed={moving}
      disabled={reduced}
      aria-label={reduced ? "Motion off by device settings" : moving ? "Motion on" : "Motion off"}
      onClick={toggleMotion}
    >
      <Asterisk size={17} strokeWidth={1.5} />
      <span>Motion {moving ? "on" : "off"}</span>
    </button>
  );
  return (
    <div
      className={home ? "hd hd-home" : "hd hd-auth"}
      style={stadiumSurface()}
      data-theme={bright ? "bright" : "dark"}
      data-motion={moving ? "on" : "off"}
    >
      <SurfaceMotion />
      <header className="hd-header">
        <Brand onBack={onBack} />
        <nav aria-label="Main navigation">
          {!home && (
            <span className="hd-header-label">
              THE CRICKET AUCTION PLATFORM
            </span>
          )}
          <div role="group" aria-label="Appearance" className="hd-theme">
            <button
              type="button"
              aria-label="Dark"
              aria-pressed={!bright}
              onClick={() => setBright(false)}
            >
              <Moon size={14} />
              <span>Dark</span>
            </button>
            <button
              type="button"
              aria-label="Bright"
              aria-pressed={bright}
              onClick={() => setBright(true)}
            >
              <Sun size={14} />
              <span>Bright</span>
            </button>
          </div>
          {home ? (
            <>
              <a
                className="hd-nav-link hd-contact-link"
                href="#contact"
                onClick={(e) => {
                  e.preventDefault();
                  document
                    .getElementById("contact")
                    ?.scrollIntoView({
                      behavior: moving ? "smooth" : "instant",
                    });
                  document
                    .getElementById("contact-title")
                    ?.focus({ preventScroll: true });
                }}
              >
                Contact us
              </a>
              <button className="hd-nav-link" onClick={onSignIn}>
                Sign in
              </button>
              <button className="hd-cta" onClick={onSignUp}>
                Sign up free <ArrowRight size={16} />
              </button>
            </>
          ) : (
            motionControl
          )}
        </nav>
      </header>
      {children}
      <footer className="hd-footer">
        <div>
          <span>© {new Date().getFullYear()} Hammerdown</span>
          {home && (
            <nav aria-label="Footer">
              <InfoLink type="Privacy">Privacy</InfoLink>
              <InfoLink type="Terms">Terms</InfoLink>
              <a href="#contact">Contact</a>
              <button onClick={onSignIn}>Sign in</button>
            </nav>
          )}
          {home ? motionControl : <small>THE GAME STARTS WITH YOU.</small>}
        </div>
        {home && (
          <p>
            HBL PSL and its team names and logos belong to their owners.
            Hammerdown is independent and not affiliated with the PCB or the HBL
            PSL.
          </p>
        )}
      </footer>
    </div>
  );
}

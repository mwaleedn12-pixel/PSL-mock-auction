"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Asterisk,
  ChevronDown,
  ChevronRight,
  LogOut,
  Moon,
  PencilLine,
  Settings2,
  Star,
  Sun,
  X,
  Eye,
} from "lucide-react";
import { Brand, useMotionPreference, usePreference } from "./HammerdownFrame";
import { useAuction } from "@/context/AuctionContext";
import { getSupabase } from "@/lib/supabase";

function Review({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [stars, rate] = useState(0),
    [hover, preview] = useState(0),
    [body, write] = useState(""),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [done, finish] = useState(false);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  async function save() {
    if (!stars || busy) return;
    setBusy(true);
    fail("");
    try {
      const db = getSupabase();
      if (!db) throw Error("Reconnect to submit your review.");
      const { error } = await db.rpc("psl_submit_review", {
        rating: stars,
        body: body.trim(),
      });
      if (error) throw error;
      finish(true);
    } catch {
      fail("Your review could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      aria-label="Review Hammerdown"
      className="ad-dialog hd-review"
      onCancel={close}
    >
      <div className="ad-body">
        <div className="ad-line">
          <h2 className="ad-grow">Review Hammerdown</h2>
          <button
            className="ad-btn ad-square"
            aria-label="Close"
            onClick={close}
          >
            <X />
          </button>
        </div>
        {done ? (
          <p role="status">Thanks for sharing your feedback!</p>
        ) : (
          <>
            <p>Your feedback helps us improve the next auction.</p>
            <strong>Overall rating (required)</strong>
            <div
              className="hd-stars"
              role="group"
              aria-label="Overall rating"
              onMouseLeave={() => preview(0)}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  aria-label={n + " stars"}
                  aria-pressed={stars === n}
                  onMouseEnter={() => preview(n)}
                  onClick={() => rate(n)}
                >
                  <Star
                    fill={n <= (hover || stars) ? "currentColor" : "none"}
                  />
                </button>
              ))}
            </div>
            <label className="ad-field">
              Your review (optional)
              <textarea
                rows={4}
                maxLength={500}
                value={body}
                placeholder="What worked well? What could we improve?"
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <small style={{ textAlign: "right" }}>{body.length}/500</small>
            <small>
              Hammerdown may feature your first name and review on the homepage.
            </small>
            {error && <p role="alert">{error}</p>}
            <div className="ad-line">
              <span className="ad-grow" />
              <button className="ad-btn" onClick={close}>
                Cancel
              </button>
              <button
                className="ad-btn ad-go"
                disabled={!stars || busy}
                onClick={save}
              >
                {busy ? "Saving…" : "Submit review"}
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

export function AccountBar({
  home,
  children,
  room = false,
}: {
  home: () => void;
  children?: ReactNode;
  room?: boolean;
}) {
  const { adminUser, activeFranchise, logoutToSpectator, role } = useAuction();
  const viewer = role === "spectator";
  const name =
    adminUser?.name ||
    activeFranchise?.ownerName ||
    (viewer ? "Viewer" : "Owner");
  const label = viewer
    ? "Read only"
    : role === "admin"
      ? "Organization admin"
      : "Team owner";
  const router = useRouter();
  const [bright, toggle] = usePreference("hammerdown.bright", false);
  const { moving, reduced, toggleMotion } = useMotionPreference();
  const [review, open] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = menu.current!;
    function outside(e: Event) {
      if (!el.contains(e.target as Node)) el.open = false;
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && el.open) {
        el.open = false;
        el.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <>
      <header className={room ? "ad-wrap room-bar" : "ad-bar ad-line"}>
        <Brand onBack={home} />
        {children}
        <button
          className="ad-btn ad-square"
          aria-label="Change theme"
          onClick={() => toggle(!bright)}
        >
          {bright ? <Moon /> : <Sun />}
        </button>
        <button
          className="ad-btn hd-motion-switch"
          disabled={reduced}
          aria-label="Motion"
          aria-pressed={moving}
          onClick={toggleMotion}
        >
          <Asterisk />
          <span>Motion {moving ? "on" : "off"}</span>
        </button>
        <details className="ad-account" ref={menu}>
          <summary aria-label={name + " account"}>
            <span>
              {viewer ? (
                <Eye />
              ) : (
                name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((s) => s[0])
                  .join("")
              )}
            </span>
            <div>
              {name}
              <small>{label}</small>
            </div>
            <ChevronDown />
          </summary>
          <div
            className="ad-menu"
            onClick={() => {
              menu.current!.open = false;
            }}
          >
            <section>
              <strong>{name}</strong>
              <small>{label}</small>
            </section>
            {viewer ? (
              <>
                <Link href="/#signup">
                  Sign up
                  <ChevronRight />
                </Link>
                <Link href="/#login">
                  Log in
                  <ChevronRight />
                </Link>
              </>
            ) : (
              <>
                <Link href="/account">
                  <Settings2 />
                  <div className="ad-grow">
                    Account settings<small>Name and password</small>
                  </div>
                  <ChevronRight />
                </Link>
                <button onClick={() => open(true)}>
                  <PencilLine />
                  <span className="ad-grow">Write a review</span>
                  <ChevronRight />
                </button>
                <button
                  className="hd-exit"
                  onClick={() => {
                    logoutToSpectator();
                    router.replace("/");
                  }}
                >
                  <LogOut />
                  Sign out
                </button>
              </>
            )}
          </div>
        </details>
      </header>
      {review && <Review close={() => open(false)} />}
    </>
  );
}

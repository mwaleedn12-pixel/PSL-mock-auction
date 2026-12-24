"use client";

import { PlayerPortrait } from "./PlayerPortrait";
import { useEffect, useRef, useState } from "react";
import { Clock, Shield, ArrowUpRight } from "lucide-react";
import { useAuction } from "@/context/AuctionContext";
import { getNextMinimumIncrement } from "@/lib/rules";
import type { RtmChoice } from "@/types/auction";

export function RtmModal() {
  const {
    rtmState: r,
    settings,
    franchises,
    players,
    activeFranchise,
    role,
    auctionStatus,
    respondRtm,
    cancelRtm,
  } = useAuction();
  const ref = useRef<HTMLDialogElement>(null);
  const [now, tick] = useState(Date.now);
  const [error, report] = useState("");
  const [sending, send] = useState(false);
  const [price, edit] = useState("");
  useEffect(() => {
    const dialog = ref.current;
    if (!r?.active || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [r?.active]);
  useEffect(() => {
    if (!r?.active) return;
    report("");
    edit("");
    tick(Date.now());
    const interval = setInterval(() => tick(Date.now()), 250);
    return () => clearInterval(interval);
  }, [r?.active, r?.expiresAt]);
  if (!r?.active) return null;
  const old = franchises.find((f) => f.id === r.originalFranchiseId);
  const player = players.find((p) => p.id === r.playerId);
  const raising = r.stage === "awaiting_raise",
    initial = r.stage === "prompt_rtm";
  const acting = raising ? r.highestBidderFranchiseId : r.originalFranchiseId;
  const team = raising ? r.highestBidderFranchiseName : r.originalFranchiseName;
  const eligible =
    role === "admin" ||
    (role === "team_owner" && activeFranchise?.id === acting);
  const seconds = Math.max(0, Math.ceil(((r.expiresAt ?? 0) - now) / 1000));
  const min =
    r.initialBidAmount +
    getNextMinimumIncrement(r.initialBidAmount, settings.basePrices);
  const amount = r.revisedBidAmount ?? r.initialBidAmount;
  const money = (n: number) =>
    (settings.currency || "PKR") +
    " " +
    (n >= 1e7 ? n / 1e7 + " Cr" : n / 1e5 + " L");
  const busy = !!r.answer || sending || !seconds || auctionStatus !== "Live";
  async function choose(choice: RtmChoice) {
    if (busy) return;
    send(true);
    try {
      report(
        await respondRtm(
          choice,
          choice === "raise"
            ? price
              ? Math.round(Number(price) * 1e5)
              : min
            : undefined,
        ),
      );
    } catch {
      report("Unable to confirm. Check your connection.");
    } finally {
      send(false);
    }
  }
  return (
    <dialog
      ref={ref}
      aria-label="Right to match"
      className="rtm-sheet"
      onCancel={(e) => e.preventDefault()}
      style={
        {
          "--club": old?.primaryColor || "#75c9ff",
          "--trim": old?.secondaryColor || "#ffb352",
        } as React.CSSProperties
      }
    >
      <header>
        {old?.logo ? <img alt="" src={old.logo} /> : <Shield />}
        <div>
          <small>RIGHT TO MATCH · LAST SEASON</small>
          <h2>{r.originalFranchiseName}</h2>
        </div>
        <b>
          <Clock /> {seconds}s
        </b>
      </header>
      <progress max="30" value={seconds} />
      <section>
        <div className="rtm-player">
          {player && <PlayerPortrait player={player} className="rtm-portrait" />}
          <div>
            <h3>{player?.name}</h3>
            <p>
              {player?.primaryRole} · {player?.nationality}
            </p>
          </div>
        </div>
        <div className="rtm-offer">
          <div>
            <small>{r.revisedBidAmount ? "FINAL PRICE" : "LEADING BID"}</small>
            <h2>{money(amount)}</h2>
            <p>{r.highestBidderFranchiseName}</p>
          </div>
          <div>
            <small>RTM CARDS</small>
            <h2>{old?.rtmCardsLeft ?? 2}</h2>
            <p>{money(old?.remainingPurse ?? 0)} left</p>
          </div>
        </div>
        <strong>
          {raising
            ? "Raise the price or keep the current bid"
            : initial
              ? "Use a right-to-match card?"
              : "Match the final price?"}
        </strong>
        <p>
          {r.answer
            ? "Decision sent · Waiting for the auctioneer"
            : auctionStatus !== "Live"
              ? "Auction paused"
              : team + " to decide"}
        </p>
        {eligible && raising && (
          <label>
            Final bid in lakh · minimum {money(min)}
            <input
              type="number"
              min={min / 1e5}
              step="0.01"
              placeholder={String(min / 1e5)}
              value={price}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        {eligible && (
          <footer>
            <button
              disabled={busy}
              onClick={() =>
                choose(raising ? "hold" : initial ? "decline" : "pass")
              }
            >
              {raising ? "Keep price" : "Decline"}
            </button>
            <button
              disabled={busy}
              onClick={() =>
                choose(raising ? "raise" : initial ? "exercise" : "match")
              }
            >
              {raising
                ? "Raise bid"
                : initial
                  ? "Use RTM"
                  : "Match " + money(amount)}{" "}
              <ArrowUpRight />
            </button>
          </footer>
        )}
        {role === "admin" && (
          <button className="rtm-cancel" disabled={busy} onClick={cancelRtm}>
            Cancel RTM · Sell at {money(r.initialBidAmount)}
          </button>
        )}
      </section>
    </dialog>
  );
}

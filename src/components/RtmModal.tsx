"use client";
import { useState, useEffect } from "react";
import { useAuction } from "@/context/AuctionContext";
import { formatPKR } from "@/lib/rules";
import { Timer } from "lucide-react";

export function RtmModal() {
  const a = useAuction();
  const r = a.rtmState;
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!r?.active) return;
    setNow(Date.now());
    const job = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(job);
  }, [r?.active, r?.expiresAt]);
  if (!r?.active) return null;
  const seconds = Math.max(0, Math.ceil(((r.expiresAt || 0) - now - a.clockOffset) / 1000));
  const raising = r.stage === "awaiting_raise";
  const initial = r.stage === "prompt_rtm";
  const actingId = raising ? r.highestBidderFranchiseId : r.originalFranchiseId;
  const acting = a.role === "team_owner" && a.authenticatedFranchiseId === actingId && !r.decision;
  const price = r.revisedBidAmount ?? r.initialBidAmount;
  const player = a.players.find((p) => p.id === r.playerId)?.name;
  const team = raising ? r.highestBidderFranchiseName : r.originalFranchiseName;
  const countdown = (
    <span className="flex items-center gap-1 font-bold tabular-nums">
      <Timer size={18} />
      {seconds}s
    </span>
  );
  if (!acting)
    return (
      <section className="panel space-y-2" aria-live="polite">
        <div className="flex justify-between">
          <h2>Right to match</h2>
          {countdown}
        </div>
        <b>
          {player} · {formatPKR(price)}
        </b>
        <p className="muted">
          {r.decision
            ? "Settling sale…"
            : "Waiting for " + team + (raising ? " to set the final price." : " to decide.")}
        </p>
      </section>
    );
  return (
    <dialog
      open
      role="dialog"
      aria-label="Right to match"
      className="fixed inset-0 z-50 m-0 h-full w-full max-w-none max-h-none grid place-items-center p-4 bg-slate-950/75"
    >
      <section className="panel space-y-5 w-full max-w-md max-h-[92dvh] overflow-auto">
        <div className="flex justify-between items-center">
          <span className="eyebrow text-link">Right to match</span>
          {countdown}
        </div>
        <div>
          <h2>{player}</h2>
          <p className="muted mt-2">
            {r.highestBidderFranchiseName} · {formatPKR(price)}
          </p>
        </div>
        <progress
          aria-label="Decision time"
          max={30}
          value={seconds}
          className="w-full h-2 accent-blue-400"
        />
        {raising ? (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (pending) return;
              setPending(true);
              setError("");
              try {
                const result = await a.submitRtmRaise(Number(amount));
                if (!result.success) setError(result.message);
              } finally {
                setPending(false);
              }
            }}
          >
            <p>
              {r.originalFranchiseName} exercised RTM. Enter one final offer above{" "}
              {formatPKR(r.initialBidAmount)}. If they decline, you pay the new price.
            </p>
            <label className="block">
              Final offer in PKR
              <input
                autoFocus
                className="field"
                type="number"
                inputMode="numeric"
                required
                min={r.initialBidAmount + 1}
                step={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button disabled={pending || !seconds} className="action w-full">
              Submit revised final bid
            </button>
          </form>
        ) : (
          <>
            <p>
              {initial
                ? "Request a final offer from " +
                  r.highestBidderFranchiseName +
                  ". You spend a card only if you match that offer."
                : "Use one RTM card and pay " + formatPKR(price) + " to sign " + player + "."}
            </p>
            <button
              className="action w-full"
              disabled={!seconds}
              onClick={initial ? a.exerciseRtm : a.acceptRtmFinal}
            >
              {initial ? "Exercise RTM" : "Match & sign for " + formatPKR(price)}
            </button>
            <button
              className="quiet w-full"
              disabled={!seconds}
              onClick={initial ? a.declineRtmInitial : a.declineRtmFinal}
            >
              Decline · Sell to {r.highestBidderFranchiseName}
            </button>
          </>
        )}
        <p className="muted">When time runs out, the highest bidder pays the latest valid price.</p>
      </section>
    </dialog>
  );
}

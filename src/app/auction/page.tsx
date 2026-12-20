"use client";
import { useState } from "react";
import Link from "next/link";
import { useAuction } from "@/context/AuctionContext";
import { formatPKR, getMaxOverseasForSquadSize, getNextMinimumIncrement } from "@/lib/rules";
import { FranchiseLogo } from "@/components/FranchiseLogo";
import { RoomControls } from "@/components/RoomControls";
import { Career, Portrait } from "@/components/PlayerProfile";
import { PlayerList, Wish } from "@/components/PlayerList";
import { Unsold } from "@/components/Unsold";
import { RtmModal } from "@/components/RtmModal";
import { isSupabaseConfigured } from "@/lib/supabase";
import { Gavel } from "lucide-react";
import type { Franchise } from "@/types/auction";

function BidDesk() {
  const {
    currentPlayer: p,
    highestBid: bid,
    franchiseStatuses,
    activeFranchise: team,
    placeBid,
    skipCurrentPlayer,
    outCurrentPlayer,
    timer,
    isTimerRunning,
  } = useAuction();
  const [amount, setAmount] = useState(""),
    [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  if (!team || !p) return null;
  const min = bid ? bid.amount + getNextMinimumIncrement(bid.amount) : p.basePrice;
  const status = franchiseStatuses[team.id];
  if (status === "out" || bid?.franchiseId === team.id || !isTimerRunning || timer <= 0)
    return (
      <p className="font-semibold text-[#b1ceff]">
        {status === "out"
          ? "You withdrew from this player"
          : bid?.franchiseId === team.id
            ? "Your team leads"
            : "Bidding closed"}
      </p>
    );
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
          const res = await placeBid(team.id, amount ? Number(amount) : min);
          setMsg(res.success ? "" : res.message);
          if (res.success) setAmount("");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="flex flex-wrap gap-2">
        <input
          className="field !w-40 flex-grow"
          type="number"
          min={min}
          step={1}
          aria-label="Bid in PKR"
          placeholder={"PKR " + min}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <button disabled={busy} className="lime grow">
          <Gavel size={17} />
          Bid {formatPKR(Number(amount) || min)}
        </button>
      </div>
      <div className="flex items-center gap-4 text-sm">
        <button type="button" disabled={busy || status === "skipped"} onClick={() => skipCurrentPlayer()}>
          {status === "skipped" ? "Skipped" : "Skip for now"}
        </button>
        <button type="button" disabled={busy} onClick={() => outCurrentPlayer()}>
          Withdraw from player
        </button>
      </div>
      {msg && <p role="status">{msg}</p>}
    </form>
  );
}

export default function Auction() {
  const a = useAuction();
  const {
    role,
    auctionStatus: status,
    activeFranchise: team,
    settings,
    players,
    currentPlayer: p,
    highestBid: bid,
  } = a;
  const live = status === "Live",
    done = status === "Completed";
  const upcoming = players.filter((x) => x.status === "upcoming");
  const next = upcoming.find((x) => x.id !== p?.id);
  const waiting = status === "Ready" && settings.playerOccurrenceOrder === "random";
  const squad = (f: Franchise) => players.filter((x) => x.soldToFranchiseId === f.id);
  function slots(f: Franchise) {
    const owned = squad(f),
      foreign = owned.filter((p) => p.isOverseas).length;
    const left = Math.max(0, settings.maxSquadSize - owned.length);
    return {
      foreign,
      left,
      min: Math.max(0, settings.minSquadSize - owned.length),
      overseas: Math.max(
        0,
        Math.min(left, (settings.maxOverseas ?? getMaxOverseasForSquadSize(owned.length + 1)) - foreign),
      ),
    };
  }
  const [expanded, expand] = useState(false);
  const wish = players.filter((x) => a.watchlists.some((w) => w.playerId === x.id));
  return (
    <div className={"desk space-y-5 " + (live ? "live-room" : "")}>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="eyebrow text-emerald-700">
            {team?.name ?? (role === "admin" ? "Admin controls" : "Viewer · Read only")} &nbsp; / &nbsp;{" "}
            {status}
          </div>
          <h1 className="mt-1">{settings.name}</h1>
          {status === "Scheduled" && (
            <p>Starts {new Date(settings.scheduledStartTime!).toLocaleString()}</p>
          )}
        </div>
        {role === "admin" ? (
          <RoomControls />
        ) : (
          <Link className="quiet squad-link" href="/squads">
            View squads →
          </Link>
        )}
      </div>
      {!live && !done && (
        <details className="panel">
          <summary className="font-bold cursor-pointer">Auction rules</summary>
          <div className="gridform mt-4">
            {[
              ["Team purse", formatPKR(settings.totalPursePerTeam)],
              ["Players per team", settings.minSquadSize + "–" + settings.maxSquadSize],
              ["Overseas limit", settings.maxOverseas ?? "5–7 by squad size"],
              ["Minimum U23", settings.minUncappedU23Squad],
              ["Minimum Emerging", settings.minEmerging ?? 0],
              ["RTM cards", settings.enableRTM ? settings.rtmCardsPerFranchise : "Off"],
              ["Timer", settings.defaultTimerSeconds + "s"],
              ["Player order", settings.playerOccurrenceOrder],
              ["Unsold round", settings.reEnterUnsoldRule],
            ].map(([name, value]) => (
              <div key={name}>
                <span className="muted block">{name}</span>
                <b>{value}</b>
              </div>
            ))}
          </div>
        </details>
      )}
      {team && (
        <section
          className={
            "panel purse grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3" +
            (expanded ? " expanded" : "")
          }
        >
          {[
            ["Total purse", formatPKR(team.initialPurse)],
            ["Spent", formatPKR(team.initialPurse - team.remainingPurse)],
            ["Remaining", formatPKR(team.remainingPurse)],
            ["Bought", squad(team).filter((p) => p.status === "sold").length],
            ["To minimum", slots(team).min],
            ["Overseas left", slots(team).overseas],
            ["RTM cards", settings.enableRTM ? team.rtmCardsLeft : "Off"],
          ].map(([k, v]) => (
            <div key={k}>
              <span className="muted">{k}</span>
              <div className="font-extrabold text-base">{v}</div>
            </div>
          ))}
          {live && (
            <button
              className="text-link wallet-toggle"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              {expanded ? "Less" : "Details"}
            </button>
          )}
        </section>
      )}
      <Unsold />
      <RtmModal key={a.rtmState?.playerId} />
      <div className="grid lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] gap-5">
        <section className="darkpanel min-w-0 space-y-6">
          <div className="flex items-center justify-between">
            <div className="eyebrow text-[#b1ceff]">
              {done
                ? "Final results"
                : live
                  ? "● On the table"
                  : status === "Paused"
                    ? "Paused"
                    : waiting
                      ? "Random draw"
                      : "First in queue"}
            </div>
            {!done && (
              <div
                className={
                  "rounded-full grid place-content-center w-16 h-16 border-4 font-black text-xl tabular-nums " +
                  (live && a.timer <= 5 ? "border-orange-400 text-orange-300" : "border-[#b1ceff]")
                }
              >
                {live || status === "Paused" ? a.timer : settings.defaultTimerSeconds}s
              </div>
            )}
          </div>
          {p && !waiting ? (
            <>
              <div className="flex items-center gap-4">
                <Portrait player={p} size={84} />
                <div className="min-w-0">
                  <div className="flex items-center">
                    <h2 className="!text-3xl break-words">{p.name}</h2>
                    <Wish player={p} />
                  </div>
                  <p className="text-emerald-100">
                    {p.primaryRole} · {p.nationality} · {p.category}
                    {p.isUnder23 && p.isUncapped ? " · U23" : ""}
                  </p>
                  {p.previousFranchiseId && (
                    <p className="text-xs mt-1 text-teal-200">
                      Previous team · {a.franchises.find((f) => f.id === p.previousFranchiseId)?.name}
                    </p>
                  )}
                </div>
              </div>

              <div className="border-t border-white/20 pt-5 flex justify-between items-end flex-wrap gap-3">
                <div>
                  <div className="text-sm text-teal-100">{bid ? "Highest bid" : "Base price"}</div>
                  <div className="text-3xl sm:text-4xl font-black tracking-tight text-[#b1ceff] mt-1">
                    {formatPKR(bid?.amount ?? p.basePrice)}
                  </div>
                </div>
                <b>{bid?.franchiseName ?? (live ? "No bids yet" : "Bidding closed")}</b>
              </div>
              {live && !a.rtmState && <BidDesk key={p.id} />}
              <Career player={p} />
            </>
          ) : (
            <>
              <h2 className="!text-3xl">
                {done
                  ? "Round complete"
                  : waiting
                    ? "The first player will be drawn at the start."
                    : "Waiting for the player list"}
              </h2>
              <Link className="lime" href={done ? "/reports" : "/players"}>
                {done ? "View results" : "Browse players"} →
              </Link>
            </>
          )}
        </section>
        <aside className="panel space-y-5">
          <div className="grid grid-cols-3 gap-2">
            {["upcoming", "sold", "unsold"].map((key, i) => (
              <div className="rounded-xl tile p-3" key={key}>
                <div className="muted">{["Available", "Sold", "Unsold"][i]}</div>
                <b className="text-2xl">{players.filter((x) => x.status === key).length}</b>
              </div>
            ))}
          </div>
          <h3>Up next</h3>
          {next && !waiting ? (
            <div className="flex gap-3 items-center">
              <Portrait player={next} />
              <div>
                <b>{next.name}</b>
                <p className="muted">
                  {next.primaryRole} · {formatPKR(next.basePrice)}
                </p>
              </div>
              <Wish player={next} />
            </div>
          ) : (
            <p className="muted">{waiting ? "Draw pending" : "No more players queued"}</p>
          )}
          <h3>Live activity</h3>
          <div aria-live="polite" className="space-y-2 max-h-44 overflow-auto">
            {a.eventLogs.slice(0, 8).map((log) => (
              <p key={log.id} className="text-[13px] border-l-2 border-emerald-400 pl-2">
                {log.description}
              </p>
            ))}
            {!a.eventLogs.length && <p className="muted">Bids and sales will appear here.</p>}
          </div>
        </aside>
      </div>
      {team && (
        <section className="panel space-y-3">
          <h2>My wishlist · {wish.length}</h2>
          <div className="flex gap-2 flex-wrap">
            {wish.map((x) => (
              <div className="rounded-xl bg-rose-50 px-3 flex gap-2 items-center" key={x.id}>
                {x.name} · {x.status}
                <Wish player={x} />
              </div>
            ))}
            {!wish.length && (
              <span className="muted">Tap the heart beside a player to save them privately.</span>
            )}
          </div>
        </section>
      )}
      <section className="panel space-y-4">
        <h2>Franchise standings</h2>
        <div className="overflow-auto">
          <table className="board">
            <thead>
              <tr>
                {[
                  "Franchise",
                  "Remaining",
                  "Spent",
                  "Squad",
                  "To min",
                  "Local",
                  "Overseas",
                  "Open slots",
                  "Overseas left",
                  "U23",
                  "Emerging",
                  "RTM",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {a.franchises.map((f) => {
                const { foreign, min, left, overseas } = slots(f),
                  own = squad(f);
                return (
                  <tr key={f.id} className={team?.id === f.id ? "bg-emerald-50" : ""}>
                    <td>
                      <div className="flex items-center gap-2">
                        <FranchiseLogo franchise={f} size={34} />
                        <b>{f.name}</b>
                      </div>
                    </td>
                    <td>
                      <b>{formatPKR(f.remainingPurse)}</b>
                    </td>
                    <td>{formatPKR(f.initialPurse - f.remainingPurse)}</td>
                    <td>
                      {own.length}/{settings.maxSquadSize}
                    </td>
                    <td>{min}</td>
                    <td>{own.length - foreign}</td>
                    <td>{foreign}</td>
                    <td>{left}</td>
                    <td>{overseas}</td>
                    <td>
                      {own.filter((x) => x.isUnder23 && x.isUncapped).length}/
                      {settings.minUncappedU23Squad}
                    </td>
                    <td>
                      {own.filter((x) => x.category === "Emerging").length}/{settings.minEmerging || 0}
                    </td>
                    <td>{settings.enableRTM ? f.rtmCardsLeft : "Off"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted">
          Any open slot can go to a local player. Overseas availability reflects the next purchase and
          current squad size.
        </p>
      </section>
      <PlayerList compact />
      {role !== "spectator" && isSupabaseConfigured() && (
        <details className="panel">
          <summary className="font-bold cursor-pointer">Owners and admin chat</summary>
          <div className="space-y-2 my-4 max-h-52 overflow-auto">
            {a.messages
              .filter((m) => m.channel === "owners")
              .slice(-50)
              .reverse()
              .map((m) => (
                <div key={m.id} className="break-words">
                  <b>{m.senderName}</b> · {m.text}{" "}
                  {role === "admin" && !m.id.startsWith("msg-init") && (
                    <button className="underline text-xs" onClick={() => a.deleteMessage(m.id)}>
                      Remove
                    </button>
                  )}
                </div>
              ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              a.sendMessage("owners", String(new FormData(e.currentTarget).get("chat")));
              e.currentTarget.reset();
            }}
          >
            <input
              name="chat"
              className="field"
              placeholder="Message all owners and admin"
              required
              maxLength={500}
            />
            <button className="action">Send</button>
          </form>
        </details>
      )}
    </div>
  );
}

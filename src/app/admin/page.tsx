"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useAuction } from "@/context/AuctionContext";
import { Access } from "@/components/Access";
import { Invitations } from "@/components/Invitations";
import { RoomControls } from "@/components/RoomControls";
import { Unsold } from "@/components/Unsold";

import { Psl11RetentionManager } from "@/components/Psl11RetentionManager";
import type { AuctionSettings } from "@/types/auction";

export default function Admin() {
  const a = useAuction();
  const tabs = ["Rules", "Player pool", "Retentions", "Invitations", "Go live"];
  const [tab, select] = useState(a.auctionStatus === "Ready" ? "Rules" : "Go live");
  const [dirty, setDirty] = useState(false);
  function setTab(next: string) {
    if (next === tab) return;
    if (dirty && !confirm("Leave without saving your rules?")) return;
    setDirty(false);
    select(next);
  }
  if (a.role !== "admin") return <Access admin />;
  const ready = a.auctionStatus === "Ready";

  const queue = a.players.filter((p) => p.status === "upcoming");
  return (
    <div className="desk space-y-5">
      <section className="darkpanel flex flex-wrap gap-5 justify-between items-center">
        <div>
          <div className="eyebrow text-[#b1ceff]">Admin &nbsp; / &nbsp; {a.auctionStatus}</div>
          <h1 className="mt-2">{a.settings.name}</h1>
          <p className="mt-2 text-teal-100">
            {queue.length} to auction · {a.settings.defaultTimerSeconds}s per player ·{" "}
            {a.settings.playerOccurrenceOrder} order
          </p>
        </div>
        <Link
          className="lime"
          href="/auction"
          onClick={(e) => {
            if (dirty && !confirm("Leave without saving your rules?")) e.preventDefault();
          }}
        >
          Open live table →
        </Link>
      </section>
      {a.auctionStatus === "Live" && a.currentPlayer && (
        <Link className="panel flex flex-wrap items-center justify-between gap-3" href="/auction">
          <b>
            {a.currentPlayer.name} · {a.rtmState ? "RTM" : a.timer + "s"}
          </b>
          <span>
            {a.highestBid?.franchiseName ?? "Base price"} · PKR{" "}
            {(
              a.rtmState?.revisedBidAmount ??
              a.highestBid?.amount ??
              a.currentPlayer.basePrice
            ).toLocaleString("en-US")}
          </span>
        </Link>
      )}
      <Unsold />
      <div className="tabbar setup-tabs">
        {tabs.map((t, i) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {i + 1}. {t}
          </button>
        ))}
      </div>
      {tab === "Go live" && (
        <section className="panel flex gap-4 justify-between items-center flex-wrap">
          <div>
            <h2>
              {ready
                ? "Start auction"
                : a.auctionStatus === "Completed"
                  ? "Auction finished"
                  : "Auction clock"}
            </h2>
            {ready && (
              <p className="muted mt-1">
                {a.franchises.filter((f) => f.isClaimed).length} of {a.franchises.length} owners joined.
                Choose a local start time or leave it blank to start now.
              </p>
            )}
          </div>
          {a.auctionStatus !== "Completed" && <RoomControls />}
        </section>
      )}
      {tab === "Rules" && (
        <Settings
          onDirty={setDirty}
          next={() => {
            setDirty(false);
            select("Player pool");
          }}
        />
      )}
      {tab === "Player pool" && (
        <section className="panel space-y-4">
          <h2>Player pool</h2>
          <p>
            {queue.length} upcoming · {a.players.length - queue.length} retained or processed
          </p>
          <p className="muted">
            The default pool uses PSL 11 auction-day squads. Opening bids start at a mock PKR 60 lakh. Set
            the base price, U23 and Emerging eligibility in the player list.
          </p>
          <Link href="/players" className="quiet">
            Review players
          </Link>{" "}
          {ready && (
            <Link className="action" href="/import">
              Upload list or fetch profiles
            </Link>
          )}
          {ready && a.settings.maxDirectForeignSignings > 0 && (
            <details>
              <summary className="font-bold cursor-pointer">Direct overseas signing</summary>
              <form
                className="gridform mt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  a.directSignPlayer(
                    String(form.get("team")),
                    String(form.get("id")),
                    Number(form.get("price")),
                  );
                }}
              >
                <select className="field" required aria-label="Signing franchise" name="team">
                  {a.franchises.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <select className="field" required aria-label="Overseas player" name="id">
                  {queue
                    .filter((p) => p.isOverseas)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
                <input
                  type="number"
                  className="field"
                  min={1}
                  name="price"
                  required
                  placeholder="Agreed price (PKR)"
                />
                <button className="action">Sign player</button>
              </form>
            </details>
          )}
        </section>
      )}
      {tab === "Retentions" && <Psl11RetentionManager />}
      <div hidden={tab !== "Invitations"}>
        <Invitations />
      </div>
      {tab !== "Rules" && (
        <div className="flex justify-between gap-3">
          <button className="quiet" onClick={() => setTab(tabs[tabs.indexOf(tab) - 1])}>
            ← Back
          </button>
          {tab !== "Go live" && (
            <button className="action" onClick={() => setTab(tabs[tabs.indexOf(tab) + 1])}>
              Next · {tabs[tabs.indexOf(tab) + 1]} →
            </button>
          )}
        </div>
      )}
      {(ready || a.auctionStatus === "Completed") && (
        <details className="panel">
          <summary className="cursor-pointer font-semibold">New auction</summary>
          <p className="my-4">
            Reset results, squads, auction history and the player queue. Current owner accounts and rules
            stay in place.
          </p>
          <button
            className="quiet"
            onClick={() => {
              if (confirm("Reset this auction for all participants?")) {
                a.resetAuction();
                setTab("Rules");
              }
            }}
          >
            Reset room
          </button>
        </details>
      )}
    </div>
  );
}

function Settings({ onDirty, next }: { onDirty: (dirty: boolean) => void; next: () => void }) {
  const { settings, updateSettings, auctionStatus } = useAuction();
  const [draft, set] = useState<AuctionSettings>({
    ...settings,
    minEmerging: settings.minEmerging ?? 0,
    unsoldDiscountPercent: settings.unsoldDiscountPercent ?? 0,
  });
  const [msg, notice] = useState("");
  useEffect(
    () =>
      set({
        ...settings,
        minEmerging: settings.minEmerging ?? 0,
        unsoldDiscountPercent: settings.unsoldDiscountPercent ?? 0,
      }),
    [JSON.stringify(settings)],
  );
  function change<K extends keyof AuctionSettings>(key: K, value: AuctionSettings[K]) {
    notice("Unsaved changes");
    onDirty(true);
    set({ ...draft, [key]: value });
  }
  const number = (key: keyof AuctionSettings, title: string, min = 0, max = 100) => (
    <label>
      {title}
      <input
        className="field"
        type="number"
        required={key !== "maxOverseas"}
        min={min}
        max={max}
        placeholder="Dynamic (5–7)"
        value={String(draft[key] ?? "")}
        onChange={(e) => change(key, e.target.value === "" ? undefined : Number(e.target.value))}
      />
    </label>
  );
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        if (updateSettings(draft)) {
          notice("Settings applied");
          onDirty(false);
          if ((e.nativeEvent as SubmitEvent).submitter?.id === "continue") next();
        }
      }}
    >
      <fieldset className="space-y-5" disabled={auctionStatus !== "Ready"}>
        <h2>Room settings</h2>
        <div className="gridform">
          <label>
            Auction name
            <input
              className="field"
              required
              value={draft.name}
              onChange={(e) => change("name", e.target.value)}
            />
          </label>
          <label>
            Viewer code
            <input
              className="field"
              pattern="[A-Za-z0-9-]{4,32}"
              required
              value={draft.roomCode}
              onChange={(e) => change("roomCode", e.target.value.toUpperCase())}
            />
          </label>
          <label>
            Player order
            <select
              className="field"
              value={draft.playerOccurrenceOrder}
              onChange={(e) =>
                change(
                  "playerOccurrenceOrder",
                  e.target.value as AuctionSettings["playerOccurrenceOrder"],
                )
              }
            >
              <option value="sequential">List order</option>
              <option value="random">Random draw</option>
            </select>
          </label>
          {number("defaultTimerSeconds", "Seconds per player", 1, 3600)}
          {number("timerResetSeconds", "Seconds left after late bid", 0, 3600)}
        </div>
        <h2>Squad rules</h2>
        <div className="gridform">
          {number("totalPursePerTeam", "Purse per team (PKR)", 1, 10000000000)}
          {number("minSquadSize", "Minimum players", 1)}
          {number("maxSquadSize", "Squad limit", 1)}
          {number("maxOverseas", "Overseas limit")}
          {number("minUncappedU23Squad", "Minimum uncapped U23")}
          {number("minEmerging", "Minimum Emerging")}
          {number("minUncappedU23PlayingXI", "Uncapped U23 in XI", 0, 11)}
          {number("minOverseasPlayingXI", "Minimum overseas in XI", 0, 11)}
          {number("maxOverseasPlayingXI", "Maximum overseas in XI", 0, 11)}
          {number("maxRetentions", "Retentions per team")}
          {number("maxDirectForeignSignings", "Direct overseas signings")}
          {number("rtmCardsPerFranchise", "RTM cards per team")}
        </div>
        <p className="muted">
          Reserve PKR 60 lakh per remaining minimum slot. U23 and Emerging rules use the flags in your
          player pool. A player can qualify for both.
        </p>
        <div className="flex flex-wrap gap-5">
          {(
            [
              ["enableRTM", "Right to match"],
              ["autoSellOnAllOut", "Close when all others are out"],
              ["allowRetentions", "Retentions"],
              ["allowTradesBeforeAuction", "Pre-auction trades"],
              ["allowTradesAfterAuction", "Post-auction trades"],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={!!draft[key]}
                onChange={(e) => change(key, e.target.checked)}
              />{" "}
              {label}
            </label>
          ))}
        </div>
        <h2>Unsold players</h2>
        <div className="gridform">
          <label>
            After the last player
            <select
              className="field"
              value={draft.reEnterUnsoldRule}
              onChange={(e) =>
                change("reEnterUnsoldRule", e.target.value as AuctionSettings["reEnterUnsoldRule"])
              }
            >
              <option value="all">Bring back all unsold players</option>
              <option value="selected">Owner nominations and admin selection</option>
              <option value="none">End the auction</option>
            </select>
          </label>
          {number("unsoldDiscountPercent", "Base price discount (%)", 0, 50)}
        </div>
        <button type="submit" id="continue" className="action">
          Save &amp; continue →
        </button>{" "}
        <button type="submit" className="quiet">
          Save settings
        </button>{" "}
        <span role="status" className="muted">
          {auctionStatus === "Ready" ? msg : "Rules are locked during the auction."}
        </span>
      </fieldset>
    </form>
  );
}

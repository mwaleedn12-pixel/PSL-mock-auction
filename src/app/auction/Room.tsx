import { useRoomPresence } from "./useRoomPresence";
import { code, teams as orderedTeams } from "../admin/model";
import { PlayerGrid } from "../admin/PlayerGrid";
import { useEffect, useRef, useState } from "react";
import { useAuction } from "@/context/AuctionContext";
import { getNextMinimumIncrement } from "@/lib/rules";
import { AudioToggle } from "@/components/AudioToggle";
import { AuctionAnnouncementOverlay } from "@/components/AuctionAnnouncementOverlay";
import { RtmModal } from "@/components/RtmModal";
import {
  colors,
  limits,
  money,
  roster,
  roleList,
  stamp,
  teamName,
  useDesk,
} from "../admin/model";
import { Badge, Crest, Photo } from "../admin/ui";
import type { Franchise } from "@/types/auction";

type Mode =
  | "Browse"
  | "Open a player"
  | "Manage player openings"
  | "Start auction"
  | "Settings"
  | "Finish auction";
function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="ad-dialog ad-wide"
      onCancel={close}
      aria-label={title}
    >
      <div className="ad-body">
        <div className="ad-line">
          <h2 className="ad-grow">{title}</h2>
          <button className="ad-btn" onClick={close}>
            Close
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function PlayerList({
  mode,
  close,
}: {
  mode?: Mode;
  close?: () => void;
}) {
  const {
    players,
    settings,
    role,
    openRun,
    auctionStatus,
    currentPlayer,
    activeFranchise,
    toggleWatchlist,
    watchlists,
  } = useAuction();
  const manage = mode === "Manage player openings";
  const preparing = ["Ready", "Draft", "Configuration"].includes(auctionStatus);
  const canOpen =
    role === "admin" && auctionStatus === "Live" && !currentPlayer;
  const [filter, pick] = useState(["", "", "", ""]),
    [q, search] = useState(""),
    [view, setView] = useState(0),
    [order, sort] = useState(0);

  const key = "queued:" + settings.id;
  const [queue, setQueue] = useState<string[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  });
  const write = (ids: string[]) => {
    setQueue(ids);
    sessionStorage.setItem(key, JSON.stringify(ids));
  };
  const pool = players.filter(
    (p) =>
      p.status === (view === 2 ? "unsold" : "upcoming") &&
      (auctionStatus !== "Live" || p.id !== currentPlayer?.id),
  );
  const queued = queue.flatMap((id) => pool.filter((p) => p.id === id));
  const matches =
    view === 1
      ? queued
      : pool.filter(
          (p) =>
            (p.name + " " + p.nationality)
              .toLowerCase()
              .includes(q.toLowerCase()) &&
            (!filter[0] || filter[0] === p.primaryRole) &&
            (!filter[1] || filter[1] === money(p.basePrice)) &&
            (!filter[2] ||
              filter[2] === (p.isOverseas ? "Overseas" : "Pakistan")) &&
            (!filter[3] ||
              filter[3] === (p.isUncapped ? "Uncapped" : "Capped")),
        );
  const start = (ids: string[]) => {
    if (!canOpen || !ids.length) return;
    openRun(ids);
    write(queue.filter((x) => !ids.includes(x)));
    close?.();
  };
  const run = () => {
    const list = matches.slice();
    if (view !== 1) {
      if (order === 0)
        for (let i = list.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [list[i], list[j]] = [list[j], list[i]];
        }
      else
        list.sort((a, b) =>
          order === 1
            ? b.basePrice - a.basePrice
            : a.name.localeCompare(b.name),
        );
    }
    if (preparing) {
      write(list.map((p) => p.id));
      setView(1);
      return;
    }
    start(list.map((p) => p.id));
  };
  if (!mode)
    return (
      <>
        <h2>
          Players <Badge>{players.length}</Badge>
        </h2>
        <PlayerGrid
          players={players}
          mine={activeFranchise?.id}
          action={(p) => mineWatch(p.id)}
        />
      </>
    );
  return (
    <>
      {mode && role === "admin" && mode !== "Browse" && (
        <div className="ad-tabs">
          {(manage
            ? ["By category", "Custom queue", "Unsold round"]
            : ["Pool", "Queue"]
          ).map((v, i) => (
            <button
              key={v}
              aria-pressed={view === i}
              onClick={() => setView(i)}
            >
              {v} {i === 1 && queued.length}
            </button>
          ))}
        </div>
      )}
      {view !== 1 && (
        <>
          <div className="ad-wrap">
            <input
              aria-label="Name or country"
              type="search"
              placeholder="Name or country"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {canOpen && mode === "Open a player" && (
              <button
                className="ad-btn"
                disabled={!matches.length}
                onClick={() =>
                  start([
                    matches[Math.floor(Math.random() * matches.length)].id,
                  ])
                }
              >
                Open a random player
              </button>
            )}
          </div>
          <div className="ad-wrap room-filters">
            {[
              roleList,
              Array.from(new Set(players.map((p) => money(p.basePrice)))),
              ["Pakistan", "Overseas"],
              ["Uncapped", "Capped"],
            ].map((opts, i) => (
              <select
                key={i}
                aria-label={["Role", "Price", "Origin", "Caps"][i]}
                value={filter[i]}
                onChange={(e) =>
                  pick(filter.map((v, j) => (i === j ? e.target.value : v)))
                }
              >
                <option value="">
                  {
                    [
                      "All roles",
                      "Any base price",
                      "All origins",
                      "All players",
                    ][i]
                  }
                </option>
                {opts.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ))}
          </div>
        </>
      )}
      <strong>{matches.length} players</strong>
      <div className="ad-list">
        {matches.map((p) => (
          <div className="ad-row ad-wrap" data-role={p.primaryRole} key={p.id}>
            <Photo p={p} />
            <div className="ad-grow">
              <strong>{p.name}</strong>
              <small>
                {p.nationality} · {p.primaryRole}{" "}
                {p.isUncapped ? "· Uncapped" : ""} · {p.status}
              </small>
              <small>
                {[p.battingStyle, p.bowlingStyle].filter(Boolean).join(" · ")}
              </small>
              {p.lastPSLTeam && (
                <small>
                  PSL 11 · {p.lastPSLTeam}{" "}
                  {p.lastPSLPrice ? money(p.lastPSLPrice) : ""}
                </small>
              )}
              {p.soldToFranchiseId && (
                <Badge>
                  {p.soldToFranchiseId.toUpperCase()} ·{" "}
                  {p.additionalSigning
                    ? "DS"
                    : money(p.soldPrice ?? p.currentPrice)}
                </Badge>
              )}
            </div>
            <b>
              <small>Base</small>
              {money(p.basePrice)}
            </b>

            {mode === "Open a player" && (
              <>
                <button
                  className="ad-btn"
                  onClick={() =>
                    write(
                      queue.includes(p.id)
                        ? queue.filter((x) => x !== p.id)
                        : [...queue, p.id],
                    )
                  }
                >
                  {queue.includes(p.id) ? "Remove" : "+ Queue"}
                </button>
                <button
                  className="ad-btn ad-go"
                  disabled={!canOpen}
                  onClick={() => start([p.id])}
                >
                  Open
                </button>
              </>
            )}
          </div>
        ))}
      </div>
      {!matches.length && (
        <p className="ad-empty">
          {view === 2
            ? "Nobody has gone unsold yet."
            : view === 1
              ? "Add players from the pool to build a custom queue."
              : "No matching players."}
        </p>
      )}
      {manage && (
        <>
          {view !== 1 && (
            <div className="ad-tabs">
              {["Random", "Highest base price first", "A–Z"].map((o, i) => (
                <button
                  key={i}
                  aria-pressed={order === i}
                  onClick={() => sort(i)}
                >
                  {o}
                </button>
              ))}
            </div>
          )}
          <button
            className="ad-btn ad-go"
            disabled={
              (!canOpen && !preparing) ||
              !matches.length ||
              (preparing && view === 1)
            }
            onClick={run}
          >
            {preparing
              ? view === 1
                ? "Queue saved"
                : "Save as custom queue"
              : "Start " +
                ["category", "custom queue", "unsold round"][view]}{" "}
            ({matches.length})
          </button>
        </>
      )}
    </>
  );
  function mineWatch(id: string) {
    return (
      activeFranchise &&
      !mode && (
        <button
          aria-label="Watch player"
          onClick={() => toggleWatchlist(activeFranchise.id, id)}
        >
          {watchlists.some((w) => w.playerId === id) ? "★" : "☆"}
        </button>
      )
    );
  }
}

export function Room() {
  const app = useAuction();
  const {
    players,
    franchises,
    settings,
    auctionStatus: status,
    currentPlayer: p,
    activeFranchise: mine,
    highestBid: bid,
    timer,
    role,
    eventLogs,
  } = app;
  const { notice } = useDesk();
  const present = useRoomPresence(
    settings.id,
    role === "team_owner" ? mine?.id : undefined,
  );
  const online = franchises.filter((f) => present.has(f.id)).length;
  const clubs = franchises
    .slice()
    .sort(
      (a, b) =>
        orderedTeams.findIndex((t) => t.id === a.id) -
        orderedTeams.findIndex((t) => t.id === b.id),
    );
  const admin = role === "admin",
    paused = status === "Paused",
    live = status === "Live",
    lobby = !live && !paused && status !== "Completed";
  const [mode, dialog] = useState<Mode | null>(null);
  const [seconds, change] = useState(settings.defaultTimerSeconds);
  const close = () => dialog(null);
  const available = players.filter((x) => x.status === "upcoming" && x !== p);
  const leader = franchises.find((t) => t.id === bid?.franchiseId);
  const next = bid
    ? bid.amount + getNextMinimumIncrement(bid.amount, settings.basePrices)
    : p?.basePrice || 0;
  const stage = useRef<HTMLDivElement>(null);
  const opened = !lobby && p && ["upcoming", "live"].includes(p.status);
  const rail = (teams: Franchise[]) => (
    <div className="team-rail">
      {teams.map((f) => {
        const pool = roster(players, f);
        return (
          <article
            className={"ad-themed" + (leader === f ? " leading" : "")}
            key={f.id}
            data-online={lobby ? present.has(f.id) : undefined}
            style={colors(f)}
          >
            <div className="ad-line">
              <Crest team={f} />
              <div>
                <strong>{teamName(f)}</strong>
                <small>
                  {leader === f
                    ? "LEADING"
                    : f.isClaimed
                      ? f.ownerName
                      : "No owner"}
                </small>
              </div>
            </div>
            <b>{money(f.remainingPurse)}</b>
            <small>
              {pool.length}/{settings.maxSquadSize} squad ·{" "}
              {pool.filter((x) => x.isOverseas).length} overseas
            </small>
          </article>
        );
      })}
    </div>
  );
  const split = Math.ceil(franchises.length / 2);
  return (
    <div className="live-desk" ref={stage}>
      <AuctionAnnouncementOverlay />
      <RtmModal />
      <div className="ad-wrap">
        <h2 className="ad-grow hd-room-name">
          <img src="/hammerdown/psl.png" alt="HBL PSL" />
          {settings.name}
        </h2>
        <Badge>{online} in the room</Badge>
        <AudioToggle />
        <button
          className="ad-btn"
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : stage.current?.requestFullscreen()
          }
        >
          Full screen
        </button>
        {admin && (
          <>
            {lobby && (
              <button
                className="ad-btn ad-go"
                disabled={
                  !players.some((x) => x.status === "upcoming") ||
                  app.tradeOffers.some((t) => t.status === "pending")
                }
                onClick={() => dialog("Start auction")}
              >
                Start auction
              </button>
            )}
            {(live || paused) && (
              <>
                <button
                  className="ad-btn"
                  onClick={paused ? app.resumeAuction : app.pauseAuction}
                >
                  {paused ? "Resume" : "Pause"}
                </button>
                <button
                  className="ad-btn"
                  disabled={!!opened}
                  onClick={() => dialog("Finish auction")}
                >
                  Finish auction
                </button>
              </>
            )}
            <button className="ad-btn" onClick={() => dialog("Settings")}>
              Settings
            </button>
          </>
        )}
        <a
          className="ad-btn"
          href={admin ? "/admin#" + settings.id : mine ? "#squad" : "/"}
        >
          Exit room
        </a>
      </div>
      {lobby && app.tradeOffers.some((t) => t.status === "pending") && (
        <a href="#trades" className="ad-note">
          Resolve pending trades before starting →
        </a>
      )}
      <div className="pitch">
        {rail(clubs.slice(0, split))}
        <section className="pitch-center">
          {paused && <Badge>Paused by the auctioneer</Badge>}
          {opened ? (
            <>
              <div className="ad-wrap">
                <Badge>ON THE BLOCK</Badge>
                <span className="ad-grow" />
                {settings.openingQueue?.length || 0} queued
              </div>
              <div className="duel">
                <div>
                  <Photo p={p} />
                  <h1>{p.name}</h1>
                  <p>
                    {p.primaryRole} · {p.nationality}
                  </p>
                  <small>Base price {money(p.basePrice)}</small>
                </div>
                <div className="bid-panel">
                  <small>{bid ? "CURRENT BID" : "OPENS AT"}</small>
                  <h1>{money(bid?.amount || p.basePrice)}</h1>
                  {leader && <Crest team={leader} />}
                  <b>{leader?.name || "No bids yet"}</b>
                  <strong className="clock">{timer}s</strong>
                </div>
              </div>
              {admin && (
                <div className="ad-wrap">
                  <button
                    disabled={!live || !bid}
                    className="ad-btn ad-go"
                    onClick={() => app.finalizePlayer(true)}
                  >
                    Sold {leader && "to " + leader.name}
                  </button>
                  <button
                    className="ad-btn"
                    disabled={!live || !!bid}
                    onClick={() => app.finalizePlayer(false)}
                  >
                    Unsold
                  </button>
                </div>
              )}
              {mine && (
                <div className="ad-wrap">
                  <button
                    className="ad-btn ad-go ad-grow"
                    disabled={!live || leader === mine}
                    onClick={() => {
                      const r = app.placeBid(mine.id, next);
                      notice(r.success ? "" : r.message);
                    }}
                  >
                    {leader === mine ? "You lead" : "Bid " + money(next)}
                  </button>
                  <button
                    className="ad-btn"
                    disabled={!live || leader === mine}
                    onClick={() => app.skipCurrentPlayer()}
                  >
                    Skip
                  </button>
                  <button
                    className="ad-btn"
                    disabled={!live || leader === mine}
                    onClick={() => app.outCurrentPlayer()}
                  >
                    Out
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="waiting">
              <div className="wait-copy">
                <small>{lobby ? "AUCTION LOBBY" : status}</small>
                <h1>
                  {lobby
                    ? settings.scheduledStartTime
                      ? "Starts " + stamp(settings.scheduledStartTime)
                      : "Waiting for the start"
                    : status === "Completed"
                      ? "Auction complete"
                      : "Waiting for the " +
                        (players.some((x) =>
                          ["sold", "unsold"].includes(x.status),
                        )
                          ? "next"
                          : "first") +
                        " player"}
                </h1>
                <p>
                  {franchises.length} teams · {players.length} players ·{" "}
                  {players.filter((x) => x.status === "unsold").length} unsold
                </p>
                {admin && (live || lobby) && (
                  <div className="ad-wrap">
                    <button
                      className="ad-btn ad-go"
                      onClick={() => dialog("Manage player openings")}
                    >
                      How players open
                    </button>
                    <button
                      className="ad-btn"
                      onClick={() => dialog("Open a player")}
                    >
                      {lobby ? "Line up the queue" : "Open a player"}
                    </button>
                  </div>
                )}
                {admin && lobby && (
                  <div className="hd-auto ad-wrap">
                    <span className="ad-grow">
                      Automatic Sold / Unsold{" "}
                      <small>When all other teams are out</small>
                    </span>
                    <button
                      className="ad-btn"
                      role="switch"
                      aria-checked={settings.autoSellOnAllOut}
                      onClick={() =>
                        app.updateSettings({
                          autoSellOnAllOut: !settings.autoSellOnAllOut,
                        })
                      }
                    >
                      {settings.autoSellOnAllOut ? "On" : "Off"}
                    </button>
                  </div>
                )}
                {!admin && (
                  <p>
                    The auctioneer will start the auction.
                    {mine ? " Stay in the room to bid for your team." : ""}
                  </p>
                )}
              </div>
              <div className="club-ring" aria-label="Owner attendance">
                <strong aria-live="polite">
                  {online}
                  <small>
                    OWNERS IN
                    <br />
                    THE ROOM
                  </small>
                </strong>
                {clubs.map((f, i) => {
                  const angle = (2 * Math.PI * i) / clubs.length,
                    isHere = present.has(f.id);
                  const label =
                    teamName(f) + (isHere ? " · In the room" : " · Offline");
                  return (
                    <span
                      key={f.id}
                      title={label}
                      aria-label={label}
                      data-online={isHere}
                      style={{
                        ...colors(f),
                        left: 50 + 40 * Math.sin(angle) + "%",
                        top: 50 - 40 * Math.cos(angle) + "%",
                      }}
                    >
                      <Crest team={f} />
                      <b>{code(f)}</b>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </section>
        {rail(clubs.slice(split))}
      </div>
      {mine && <OwnerBar team={mine} />}
      <div className="ad-duo">
        <section className="ad-inset">
          <div className="ad-line">
            <h3 className="ad-grow">Player pool</h3>
            <button className="ad-btn" onClick={() => dialog("Browse")}>
              Browse
            </button>
          </div>
          {roleList.map((r) => {
            const n = players.filter(
              (x) => x.primaryRole === r && x.status === "upcoming",
            ).length;
            return (
              <div className="ad-line ad-row" key={r}>
                {r}
                <progress
                  className="ad-grow"
                  value={n}
                  max={players.length || 1}
                />
                {n}
              </div>
            );
          })}
        </section>
        <section className="ad-inset">
          <h3>Activity</h3>
          {!eventLogs.length && <p>Waiting for the first action.</p>}
          {eventLogs
            .slice(-7)
            .reverse()
            .map((e) => (
              <div className="ad-row ad-line" key={e.id}>
                <small>{new Date(e.timestamp).toLocaleTimeString()}</small>
                {e.description}
              </div>
            ))}
        </section>
      </div>
      {mode && (
        <Dialog
          title={mode === "Browse" ? "Still to come" : mode}
          close={close}
        >
          {mode === "Start auction" ? (
            <>
              <h3>
                {franchises.length} teams · {players.length} players ·{" "}
                {money(settings.totalPursePerTeam)} per team
              </h3>
              <div className="ad-wrap">
                {franchises.map((t) => (
                  <Badge key={t.id}>
                    <Crest team={t} />
                    {t.shortName}
                  </Badge>
                ))}
              </div>
              <p>
                Starting closes signings and trades. Open the first player when
                ready.
              </p>
              <button
                className="ad-btn ad-go"
                onClick={() => {
                  app.startAuction(true);
                  close();
                }}
              >
                Start auction
              </button>
            </>
          ) : mode === "Finish auction" ? (
            <>
              <p>
                End this auction with {available.length} players still waiting?
              </p>
              <button
                className="ad-btn ad-danger"
                onClick={() => {
                  app.finishAuction();
                  close();
                }}
              >
                Finish auction
              </button>
            </>
          ) : mode === "Settings" ? (
            <>
              <label>
                Automatic sold / unsold timer (seconds)
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={seconds}
                  onChange={(e) => change(+e.target.value)}
                />
              </label>
              <button
                className="ad-btn ad-go"
                disabled={seconds < 5 || seconds > 180}
                onClick={() => {
                  app.updateSettings({ defaultTimerSeconds: seconds });
                  close();
                }}
              >
                Save settings
              </button>
            </>
          ) : (
            <PlayerList mode={mode} close={close} />
          )}
        </Dialog>
      )}
    </div>
  );
}

function OwnerBar({ team }: { team: Franchise }) {
  const { players, settings } = useAuction();
  const squad = roster(players, team),
    rules = limits(settings);
  const left = Math.max(0, settings.minSquadSize - squad.length);
  const maxBid =
    squad.length >= settings.maxSquadSize
      ? 0
      : Math.max(
          0,
          team.remainingPurse - Math.max(0, left - 1) * rules.tiers[0].price,
        );
  return (
    <a
      href="#squad"
      className="hd-owner-bar ad-wrap ad-themed"
      style={colors(team)}
    >
      <Crest team={team} />
      <div className="ad-grow">
        <small>Your team</small>
        <h3>{teamName(team)}</h3>
        <span>{team.ownerName}</span>
      </div>
      <div>
        <small>Purse left</small>
        <strong>{money(team.remainingPurse)}</strong>
      </div>
      <div>
        <small>Places to fill</small>
        <strong>{left}</strong>
        <span>of {settings.minSquadSize} min</span>
      </div>
      <div>
        <small>Overseas</small>
        <strong>{squad.filter((p) => p.isOverseas).length}</strong>
        <span>of {rules.max} max</span>
      </div>
      <div>
        <small>Max bid</small>
        <strong>{money(maxBid)}</strong>
        <span>
          {squad.length}/{settings.maxSquadSize} squad
        </span>
      </div>
    </a>
  );
}

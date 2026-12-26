import {
  Heart,
  Eye,
  Sun,
  Moon,
  Maximize,
  Settings2,
  Users,
  Lock,
  ArrowRight,
  ArrowDown,
  ArrowUp,
  Gavel,
  LayoutGrid,
  Play,
  RefreshCw,
  Square,
  Tag,
  X,
  Zap,
} from "lucide-react";
import {
  RoomSettings,
  SquadStats,
  SquadSheet,
  CountdownLabel,
} from "./RoomPanels";
import { leagueLogo, isIPL } from "@/data/ipl";
import { roles, leagueMoney } from "../admin/model";
import { playerColors } from "@/components/PlayerIdentity";
import { useRoomPresence } from "./useRoomPresence";
import { code, teams as orderedTeams } from "../admin/model";
import { PlayerGrid } from "../admin/PlayerGrid";
import { visibleInAuction } from "@/lib/platform";
import { useEffect, useMemo, useRef, useState } from "react";
import { PauseRequests, OwnerAlert } from "@/components/PauseRequests";
import { TabRefresh } from "@/components/TabRefresh";
import { useAuction } from "@/context/AuctionContext";
import { getNextMinimumIncrement, validateBid } from "@/lib/rules";
import { AudioToggle } from "@/components/AudioToggle";
import { AuctionAnnouncementOverlay } from "@/components/AuctionAnnouncementOverlay";
import { hasClip } from "@/lib/anthem";
import { closingCall, soundEngine } from "@/lib/audio";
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
import { Amount, Badge, Crest, ModalBox, PanelTitle, Photo } from "../admin/ui";
import type { Franchise, Player, WatchlistItem } from "@/types/auction";

type Mode =
  | "Browse"
  | "Change the queue"
  | "Open a player"
  | "Manage player openings"
  | "Start auction"
  | "Settings"
  | "Squad"
  | "Undo"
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
          <button
            className="ad-btn ad-square"
            aria-label="Close"
            onClick={close}
          >
            <X />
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
    players: rawPlayers,
    franchises,
    settings,
    role,
    openRun,
    setOpeningQueue: write,
    auctionStatus,
    currentPlayer,
    activeFranchise,
    toggleWatchlist,
    wishlistBusy,wishlistIssue,
    watchlists,
  } = useAuction();
  const money = leagueMoney(settings);
  const local = isIPL(settings) ? "India" : "Pakistan";
  const manage = mode === "Manage player openings";
  const preparing = ["Ready", "Draft", "Configuration"].includes(auctionStatus);
  const liveId=preparing ? undefined : currentPlayer?.id;
  const players=useMemo(()=>rawPlayers.filter(p=>visibleInAuction(p,liveId)),[rawPlayers,liveId]);
  const canOpen =
    role === "admin" && auctionStatus === "Live" && (!currentPlayer || !["upcoming", "live"].includes(currentPlayer.status));
  const [filter, pick] = useState(["", "", "", ""]),
    [q, search] = useState(""),
    [view, setView] = useState(mode === "Change the queue" ? 1 : 0),
    [limit, more] = useState(32),
    [order, sort] = useState(0);

  const editing = mode === "Open a player" || mode === "Change the queue";
  const browsing=mode==="Browse" && role==="admin";
  const filtered=filter.some(Boolean);
  const advance=settings.autoOpenNext!==false;
  const active = !preparing && currentPlayer;
  const upcoming = useMemo(()=>mode ? players.filter(
    (p) => p.status === "upcoming" && p !== active,
  ) : [],[players,mode,active]);
  const unsold = useMemo(()=>mode ? players.filter((p) => p.status === "unsold") : [],[players,mode]);
  const pool = view === 2 ? unsold : upcoming;
  const orderIds=active ? settings.openingQueue : settings.customQueue;
  const queued = useMemo(()=>lineup(upcoming,orderIds),[upcoming,orderIds]);
  const queue = queued.map((p) => p.id);
  const move = (i: number, delta: number) => {
    const ids = queue.slice();
    ids.splice(i + delta, 0, ...ids.splice(i, 1));
    write(ids);
  };
  const matches = useMemo(()=>
    view === 1
      ? queued
      : pool.filter(
          (p) =>
            (p.name + " " + p.nationality)
              .toLowerCase()
              .includes(q.trim().toLowerCase()) &&
            (!filter[0] || filter[0] === p.primaryRole) &&
            (!filter[1] || filter[1] === money(p.basePrice)) &&
            (!filter[2] || filter[2] === (p.isOverseas ? "Overseas" : local)) &&
            (!filter[3] ||
              filter[3] === (p.isUncapped ? "Uncapped" : "Capped")),
        ),[view,queued,pool,q,filter,local,settings]);
  const start = (ids: string[]) => {
    if (!canOpen || !ids.length) return;
    openRun(ids);
    close?.();
  };
  const openFirst=(id:string)=>{
    const continueGroup=advance && view!==1 && filtered && mode!=="Change the queue";
    const rest=continueGroup ? matches : view===1 ? queued : [];
    start([id,...rest.filter(p=>p.id!==id).map(p=>p.id)]);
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
    if (preparing || (browsing && active)) {
      write(list.map((p) => p.id));
      if(browsing){close?.();return;}
      setView(1);
      return;
    }
    start(list.map((p) => p.id));
  };
  const teamId = activeFranchise?.id;
  const plans=useMemo(()=>new Map(watchlists.filter(w=>w.franchiseId===teamId).map(w=>[w.playerId,w])),[watchlists,teamId]);
  const [plan,edit]=useState<string>();
  const planned=plan && players.find(p=>p.id===plan);
  const entry=plan && plans.get(plan);
  const watched = useMemo(() => teamId?new Set(plans.keys()):undefined,[teamId,plans]);
  if (!mode)
    return (
      <>
        {!activeFranchise && <PanelTitle title="Players" count={players.length}/>}
        {wishlistIssue && <p className="ad-note" role="alert">{wishlistIssue}</p>}
        {planned && entry && <BidPlan player={planned} item={entry} close={()=>edit(undefined)}/>}
        <PlayerGrid
          players={players}
          mine={activeFranchise?.id}
          liveId={["Live","Paused"].includes(auctionStatus) && currentPlayer && ["upcoming","live"].includes(currentPlayer.status) ? currentPlayer.id : undefined}
          watched={watched}
          plans={plans}
          action={(p) => mineWatch(p)}
        />
      </>
    );
  return (
    <>
      {manage && (
        <div className="hd-opening-tabs">
          {["By category", "Custom queue", "Unsold round"].map((title, i) => {
            const Icon = [LayoutGrid, Tag, RefreshCw][i];
            return (
              <button
                key={title}
                aria-pressed={i === view}
                onClick={() => setView(i)}
              >
                <span>
                  <Icon />
                </span>
                <span>
                  <strong>{title}</strong>
                  <small>
                    {[upcoming.length, queued.length, unsold.length][i]}{" "}
                    {i === 1 ? "lined up" : "players"}
                  </small>
                </span>
                {i === 1 && <Faces players={queued} />}
              </button>
            );
          })}
        </div>
      )}
      {manage && view === 1 ? (
        <>
          <div className="hd-run-summary">
            <Faces players={queued} max={8} />
            <b>{queued.length}</b>
            <div>
              <strong>players in your queue</strong>
              <small>
                {queued.length
                  ? "Opened in your order · players you add join the run"
                  : "Use Line up the queue to add players."}
              </small>
            </div>
          </div>
          <div className="hd-run-help">
            <small>
              <Play /> {advance
                ? `The first player opens at once. After each sale or unsold player, the next opens by itself after ${settings.openingDelaySeconds ?? 5} s (Auction settings).`
                : "The first player opens at once; the rest wait for manual opening."}
            </small>
            <small>
              <Gavel />{" "}
              {settings.autoCloseBidding === false
                ? "Manual Sold/Unsold is on: you decide when to close each lot."
                : "Automatic Sold/Unsold is on: each player closes by itself, so the category runs on its own."}
            </small>
          </div>
          <div className="ad-actions">
            <button className="ad-btn" onClick={close}>
              Cancel
            </button>
            <button
              className="ad-btn ad-go"
              disabled={!queued.length || (!preparing && !canOpen)}
              onClick={preparing ? close : run}
            >
              <Zap /> {preparing ? "Keep queue" : "Start the custom queue"} (
              {queued.length} {queued.length === 1 ? "player" : "players"})
            </button>
          </div>
        </>
      ) : manage ? (
        (() => {
          const priceMap = new Map<number, number>();
          for (const item of pool) priceMap.set(item.basePrice, (priceMap.get(item.basePrice) ?? 0) + 1);
          const prices = Array.from(priceMap.entries()).sort((a, b) => b[0] - a[0]);
          const localLabel = local === "India" ? "Indian" : "Pakistani";
          const filterLabels = [
            filter[0] && (filter[0] === "Batsman" ? "Batters" : filter[0] === "Bowler" ? "Bowlers" : filter[0] === "All-Rounder" ? "All-rounders" : "Keepers"),
            filter[1],
            filter[2] === local ? localLabel : filter[2],
            filter[3] === "Uncapped" ? "Uncapped only" : "",
          ].filter(Boolean);
          return (
            <>
              <div className="hd-cat-filters">
                <div className="hd-cat-row">
                  <small>ROLE</small>
                  <div className="hd-cat-pills">
                    <button
                      aria-pressed={!filter[0]}
                      onClick={() => pick([ "", filter[1], filter[2], filter[3] ])}
                    >
                      All <b>{pool.length}</b>
                    </button>
                    {roleList.map((r, i) => (
                      <button
                        key={r}
                        aria-pressed={filter[0] === r}
                        onClick={() => pick([ filter[0] === r ? "" : r, filter[1], filter[2], filter[3] ])}
                      >
                        {roles[r]} {["Batters", "Bowlers", "All-rounders", "Keepers"][i]}{" "}
                        <b>{pool.filter((x) => x.primaryRole === r).length}</b>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="hd-cat-row">
                  <small>BASE PRICE</small>
                  <div className="hd-cat-pills">
                    <button
                      aria-pressed={!filter[1]}
                      onClick={() => pick([ filter[0], "", filter[2], filter[3] ])}
                    >
                      Any <b>{pool.length}</b>
                    </button>
                    {prices.map(([price, count]) => {
                      const label = money(price);
                      return (
                        <button
                          key={price}
                          aria-pressed={filter[1] === label}
                          onClick={() => pick([ filter[0], filter[1] === label ? "" : label, filter[2], filter[3] ])}
                        >
                          {label} <b>{count}</b>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="hd-cat-row">
                  <small>PLAYERS</small>
                  <div className="hd-cat-pills">
                    <button
                      aria-pressed={!filter[2] && !filter[3]}
                      onClick={() => pick([ filter[0], filter[1], "", "" ])}
                    >
                      Any <b>{pool.length}</b>
                    </button>
                    <button
                      aria-pressed={filter[2] === "Overseas"}
                      onClick={() => pick([ filter[0], filter[1], filter[2] === "Overseas" ? "" : "Overseas", filter[3] ])}
                    >
                      ✈ Overseas <b>{pool.filter((x) => x.isOverseas).length}</b>
                    </button>
                    <button
                      aria-pressed={filter[2] === local}
                      onClick={() => pick([ filter[0], filter[1], filter[2] === local ? "" : local, filter[3] ])}
                    >
                      {localLabel} <b>{pool.filter((x) => !x.isOverseas).length}</b>
                    </button>
                    <button
                      aria-pressed={filter[3] === "Uncapped"}
                      onClick={() => pick([ filter[0], filter[1], filter[2], filter[3] === "Uncapped" ? "" : "Uncapped" ])}
                    >
                      🌟 Uncapped only <b>{pool.filter((x) => x.isUncapped).length}</b>
                    </button>
                  </div>
                </div>
              </div>
              <div className="hd-run-summary">
                <Faces players={matches} max={8} />
                <b>{matches.length}</b>
                <div>
                  <strong>{matches.length === 1 ? "player matches" : "players match"}</strong>
                  <small>{filterLabels.length ? filterLabels.join(" · ") : "Everyone"}</small>
                </div>
              </div>
              <div className="hd-cat-row hd-cat-order">
                <small>ORDER</small>
                <div className="hd-cat-pills">
                  {["🔄 Random", "📈 Highest base price first", "# A–Z"].map((o, i) => (
                    <button
                      key={i}
                      aria-pressed={order === i}
                      onClick={() => sort(i)}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
              <div className="hd-run-help">
                <small>
                  <Play /> {advance
                    ? `The first player opens at once. After each sale or unsold player, the next opens by itself after ${settings.openingDelaySeconds ?? 5} s (Auction settings).`
                    : "The first player opens at once; the rest wait for manual opening."}
                </small>
                <small>
                  <Gavel />{" "}
                  {settings.autoCloseBidding === false
                    ? "Manual Sold/Unsold is on: you decide when to close each lot."
                    : "Automatic Sold/Unsold is on: each player closes by itself, so the category runs on its own."}
                </small>
              </div>
              <div className="ad-actions">
                <button className="ad-btn" onClick={close}>
                  Cancel
                </button>
                <button
                  className="ad-btn ad-go"
                  disabled={(!canOpen && !preparing) || !matches.length}
                  onClick={run}
                >
                  <Zap />{" "}
                  {preparing
                    ? "Save as custom queue"
                    : "Start the " + (view === 2 ? "unsold round" : "category")}{" "}
                  ({matches.length} {matches.length === 1 ? "player" : "players"})
                </button>
              </div>
            </>
          );
        })()
      ) : (
        <>
          {editing && (
            <div className="ad-tabs">
              {["Pool", "Queue"].map((v, i) => (
                <button
                  key={v}
                  aria-pressed={view === i}
                  onClick={() => setView(i)}
                >
                  {v} {i === 1 && queue.length}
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
                      openFirst(
                        matches[Math.floor(Math.random() * matches.length)].id,
                      )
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
                  [local, "Overseas"],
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
          {role==="admin" && (browsing || manage || mode==="Open a player") && view!==1 && (
            <div className="ad-inset ad-wrap hd-run-status">
              <div className="ad-grow">
                <strong><Zap size={15}/> Auto-open {advance?"on":"off"}</strong>
                <small>{advance
                  ? "Start a group to continue through its matches after each result."
                  : "Each result waits for you to open the next player."}</small>
              </div>
              {browsing && (preparing || canOpen || (auctionStatus==="Live" && active)) && (
                <button className="ad-btn ad-go" disabled={!matches.length || !!(active && active.status!=="upcoming")}
                  onClick={run}>{preparing?"Save queue":active?"Replace next queue":"Start group"} ({matches.length})</button>
              )}
            </div>
          )}
          <strong>{matches.length} players</strong>
          <div className="ad-list">
            {matches.slice(0, limit).map((p, index) => (
              <div
                className="ad-row ad-wrap hd-sweep hd-player-card"
                style={playerColors(p)}
                key={p.id}
              >
                <Photo p={p} />
                <div className="ad-grow">
                  <strong>{p.name}</strong>
                  <small>
                    {p.nationality} · {p.primaryRole}{" "}
                    {p.isUncapped ? "· Uncapped" : ""} · {p.status}
                  </small>
                  <small>
                    {[p.battingStyle, p.bowlingStyle]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  {p.lastPSLTeam && (
                    <small>
                      Previous team · {p.lastPSLTeam}{" "}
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

                {browsing && canOpen && <button className="ad-btn ad-go" onClick={()=>openFirst(p.id)}>Open</button>}
                {editing && (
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
                    {view === 1 && (
                      <>
                        <button
                          className="ad-btn"
                          aria-label={"Move up " + p.name}
                          disabled={!index}
                          onClick={() => move(index, -1)}
                        >
                          <ArrowUp />
                        </button>
                        <button
                          className="ad-btn"
                          aria-label={"Move down " + p.name}
                          disabled={index === queue.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          <ArrowDown />
                        </button>
                      </>
                    )}
                    {canOpen && (
                      <button
                        className="ad-btn ad-go"
                        disabled={!canOpen}
                        onClick={() => openFirst(p.id)}
                      >
                        Open
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}
            {matches.length > limit && (
              <button className="ad-btn" onClick={() => more(limit + 32)}>
                Show more players ({matches.length - limit} left)
              </button>
            )}
          </div>
          {editing && (
            <div className="ad-actions">
              {queue.length > 0 && (
                <button
                  className="ad-btn ad-danger"
                  onClick={() => {
                    write([]);
                    close?.();
                  }}
                >
                  <Square size={14} /> Stop &amp; clear queue
                </button>
              )}
              <button className="ad-btn ad-go" onClick={close}>
                Done
              </button>
            </div>
          )}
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
                disabled={(!canOpen && !preparing) || !matches.length}
                onClick={run}
              >
                {preparing
                  ? "Save as custom queue"
                  : "Start " +
                    ["category", "custom queue", "unsold round"][view]}{" "}
                ({matches.length})
              </button>
            </>
          )}
        </>
      )}
    </>
  );
  function mineWatch({ id, name }: Player) {
    return (
      activeFranchise &&
      !mode && (
        <div className="hd-watch-actions">
        <button
          className="hd-watch"
          disabled={wishlistBusy}
          aria-label={"Wishlist · " + name}
          aria-pressed={watched?.has(id)}
          onClick={() => toggleWatchlist(activeFranchise.id, id)}
        >
          {watched?.has(id) ? "★" : "☆"}
        </button>
        {watched?.has(id) && <button className="ad-btn" aria-label={"Bid plan for "+name} onClick={()=>edit(id)}>Plan</button>}
        </div>
      )
    );
  }
}

function BidPlan({player,item,close}:{player:Player;item:WatchlistItem;close:()=>void}){
  const {editTarget,wishlistBusy,wishlistIssue}=useAuction();
  const [amount,change]=useState(item.maxIntendedBid||0);
  const [notes,write]=useState(item.notes||"");
  const [priority,rank]=useState(item.priority);
  return <ModalBox title="Private bid plan" onClose={close}>
    <div className="ad-line"><Photo p={player}/><strong>{player.name}</strong></div>
    <Amount label="Target price" optional value={amount} set={change}/>
    <small>This is a reminder. You can still bid above your target.</small>
    <div className="ad-switch" aria-label="Priority">
      {(["High","Medium","Low"] as const).map(level=><button key={level} aria-pressed={priority===level} onClick={()=>rank(level)}>{level}</button>)}
    </div>
    <label className="ad-field">Private notes
      <textarea value={notes} maxLength={300} rows={3} onChange={e=>write(e.target.value)}/>
    </label>
    {wishlistIssue && <p role="alert">{wishlistIssue}</p>}
    <button className="ad-btn ad-go" disabled={wishlistBusy||amount<0||!Number.isSafeInteger(amount)}
      onClick={async()=>{if(await editTarget({...item,priority,notes:notes.trim(),maxIntendedBid:amount||undefined}))close()}}>
      {wishlistBusy?"Saving…":"Save bid plan"}
    </button>
  </ModalBox>;
}

export function lineup(players: Player[], ids: string[] = []) {
  const available = new Map(players.map((p) => [p.id, p]));
  return Array.from(new Set(ids), (id) => available.get(id)).filter(
    (p): p is Player => !!p,
  );
}

function Faces({ players, max = 4 }: { players: Player[]; max?: number }) {
  if (!players.length) return null;
  const extra = players.length - max;
  return (
    <span className="hd-run-faces">
      {players.slice(0, max).map((p) => (
        <Photo key={p.id} p={p} />
      ))}
      {extra > 0 && <b className="hd-faces-more">+{extra}</b>}
    </span>
  );
}

function DecisionClock({ deadline }: { deadline?: number }) {
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const interval=setInterval(()=>{
      setNow(Date.now());
      if(Date.now()>=(deadline??0))clearInterval(interval);
    },250);
    return ()=>clearInterval(interval);
  },[deadline]);
  const remaining=Math.ceil(((deadline??0)-now)/1000);
  return <b>{remaining>0 ? remaining+"s" : "…"}</b>;
}

export function Room({
  navigation,
  bright,
  onTheme,
  pendingTrades = 0,
}: {
  navigation?: React.ReactNode;
  bright?: boolean;
  onTheme?: () => void;
  pendingTrades?: number;
}) {
  const app = useAuction();
  const {
    players: rawPlayers,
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
  const { notice, feedback } = useDesk();
  const liveId=["Live","Paused"].includes(status) ? p?.id : undefined;
  const players=useMemo(()=>rawPlayers.filter(x=>visibleInAuction(x,liveId)),[rawPlayers,liveId]);
  const { present, people,spectators,ready,joined,sending,issue,toggleReady,visits } = useRoomPresence(
    settings.id,
    role === "team_owner" ? mine?.id : undefined,
    role === "admin",
  );
  const activity=useMemo(()=>{
    const attendance=visits.flatMap(v=>{
      const club=franchises.find(f=>f.id===v.team);
      if(v.team && !club)return [];
      const person=club ? teamName(club)+" owner" : "Auctioneer";
      return [{...v,description:person+(v.entered?" joined the room.":" left the room.")}];
    });
    return [...attendance,...eventLogs].sort((a,b)=>b.timestamp-a.timestamp).slice(0,12);
  },[visits,franchises,eventLogs]);
  const online = franchises.filter((f) => present.has(f.id)).length;
  const readyCount=franchises.filter(f=>ready.has(f.id)).length;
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
  const money = leagueMoney(settings);
  const [viewTeam, view] = useState("");
  const favoriteKey="hammerdown.follow."+settings.id;
  const [favorite,follow]=useState("");
  useEffect(()=>{
    if(role!=="spectator"){follow("");return}
    try {follow(localStorage.getItem(favoriteKey)||"")}catch{follow("")}
  },[favoriteKey,role]);
  const setFavorite=(id:string)=>{
    follow(id);
    try {if(id)localStorage.setItem(favoriteKey,id);else localStorage.removeItem(favoriteKey)}catch{}
  };
  const followed=role==="spectator" && clubs.find(f=>f.id===favorite);
  const team = clubs.find((f) => f.id === viewTeam);
  const last = eventLogs.find((e) => e.type === "sold" || e.type === "unsold");
  const close = () => dialog(null);
  useEffect(()=>{
    if(!admin || mode || (!live && !paused) || app.rtmState?.active)return;
    const keydown=(e:KeyboardEvent)=>{
      if(e.repeat || e.defaultPrevented || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.code!=="KeyP")return;
      if(document.querySelector("dialog[open]") || (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches("input,textarea,select"))))return;
      e.preventDefault();
      if(paused)app.resumeAuction();else app.pauseAuction();
    };
    window.addEventListener("keydown",keydown);
    return ()=>window.removeEventListener("keydown",keydown);
  },[admin,mode,live,paused,app.pauseAuction,app.resumeAuction,app.rtmState]);
  const purchases=useMemo(()=>{
    const sold=new Set(players.filter(player=>player.status==="sold").map(player=>player.id));
    return eventLogs.filter(e=>e.type==="sold" && e.playerId && sold.has(e.playerId))
      .sort((a,b)=>b.timestamp-a.timestamp).filter(e=>sold.delete(e.playerId!)).slice(0,5);
  },[players,eventLogs]);
  const available = useMemo(()=>players.filter(
    (x) => x.status === "upcoming" && (lobby || x !== p),
  ),[players,lobby,p]);
  const counts=useMemo(()=>{
    const count=new Map<string,number>();
    for(const player of available)count.set(player.primaryRole,(count.get(player.primaryRole)??0)+1);
    return count;
  },[available]);
  const unsoldCount=useMemo(()=>players.filter(x=>x.status==="unsold").length,[players]);
  const bidSeconds=settings.defaultTimerSeconds || 30;
  const leader = franchises.find((t) => t.id === bid?.franchiseId);
  const call=live && bid && bid.playerId===p?.id && app.isTimerRunning && !app.rtmState?.active
    ? closingCall(timer,bidSeconds) : "";
  const next = bid
    ? bid.amount + getNextMinimumIncrement(bid.amount, settings.basePrices)
    : p?.basePrice || 0;
  const stage = useRef<HTMLDivElement>(null);
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (stage.current?.requestFullscreen) await stage.current.requestFullscreen();
      else notice("Full screen is unavailable on this device.");
    } catch {
      notice("Unable to switch full screen. Check your browser permissions.");
    }
  };
  const hasActiveLot = !!p && ["upcoming", "live"].includes(p.status);
  const opened = (live || paused) && hasActiveLot;
  const wish = mine && opened ? app.watchlists.find(item =>
    item.franchiseId === mine.id && item.playerId === p.id) : undefined;
  const queued = useMemo(()=>lineup(
    available,
    p && !lobby ? settings.openingQueue : settings.customQueue,
  ),[available,p,lobby,settings.openingQueue,settings.customQueue]);
  const [stopping, setStopping] = useState(false);
  const stopQueue = async () => {
    setStopping(true);
    try {
      const problem = await app.stopAutoRun();
      notice(problem || "Auto-opening stopped. Resume from Custom queue when ready.");
    } catch {
      notice("Unable to confirm the stop. Refresh the room and retry.");
    } finally {
      setStopping(false);
    }
  };
  const editQueue = (
    <button
      className="ad-btn hd-edit-queue"
      onClick={() => dialog("Change the queue")}
    >
      <Tag /> {queued.length ? `Change the queue (${queued.length})` : "Line up the queue"}
    </button>
  );
  const rail = (teams: Franchise[]) => (
    <div className="team-rail">
      {teams.map((f) => {
        return (
          <article
            className={"ad-themed hd-sweep" + (leader === f ? " leading" : "")}
            key={f.id}
            data-online={present.has(f.id)}
            role="button"
            tabIndex={0}
            aria-label={"View " + teamName(f) + " squad · Owner " + (present.has(f.id)?"in room":"away")}
            title={present.has(f.id)?"Owner in room":"Owner away"}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.currentTarget.click();
              }
            }}
            onClick={() => {
              view(f.id);
              dialog("Squad");
            }}
            style={colors(f)}
          >
            <div className="ad-line">
              <Crest team={f} />
              <div>
                <strong><i className="hd-seat-light" aria-hidden="true"/>{teamName(f)}</strong>
                {followed===f && <small>★ Following</small>}
                {lobby && <small>{f.ownerName || "No owner"}</small>}
              </div>
            </div>
            <small className="ad-wrap">
              PURSE LEFT {leader === f && <Badge>LEADING</Badge>}{" "}
              {mine === f && <Badge>YOU</Badge>}
            </small>
            <b>{money(f.remainingPurse)}</b>
            <SquadStats team={f} />
          </article>
        );
      })}
    </div>
  );
  const myStatus = mine && app.franchiseStatuses?.[mine.id];
  const bidDisabled =
    !live ||
    !app.isTimerRunning ||
    timer <= 0 ||
    !!app.rtmState ||
    leader === mine ||
    app.bidPending ||
    myStatus === "out";
  const blockedReason = opened && mine && leader !== mine && myStatus !== "out"
    ? validateBid(next, p, mine, bid?.amount ?? null, players,
        settings.minSquadSize, settings.maxSquadSize, settings.basePrices?.[0]?.price, settings).reason
    : undefined;
  const split = Math.ceil(franchises.length / 2);
  const needsSetup =
    !players.some((x) => x.status === "upcoming") ||
    app.tradeOffers.some((t) => t.status === "pending");
  const connection = app.roomIssue
    ? "Sync error"
    : app.isCloudConnected
      ? "Connected"
      : "Connecting…";
  const setupUrl = "/admin#" + settings.id;
  return (
    <div className="live-desk" ref={stage}>
      {mine && <RtmModal />}
      {feedback && <button className="ad-toast" onClick={() => notice("")}>
        <span role="alert">{feedback}</span> ×
      </button>}
      <header className="hd-scorebar">
        {(admin || mine) && <a className="ad-btn hd-room-home" href={admin ? "/admin" : "#dashboard"}>
          <LayoutGrid/> Dashboard
        </a>}
        <div className="hd-room-row">
          <h2 className="ad-grow hd-room-name">
            <img src={leagueLogo(settings)} alt={settings.season} />
            <span>
              <small>{settings.season} · AUCTION ROOM</small>
              {settings.name}
            </span>
          </h2>
          <div className="hd-statuses">
            <span className="hd-state" data-state={status}>
              {lobby ? "Lobby" : status}
            </span>
            <span
              className="hd-connection"
              data-online={app.isCloudConnected && !app.roomIssue}
            >
              {connection}
            </span>
            <span title={online + " teams online"}>
              <Users />
              {people} in room
            </span>
            {(admin || mine) && <span className="hd-viewers" title="Spectators in this room"><Eye/> {spectators} watching</span>}
            {!lobby && (
              <Badge>
                {settings.autoCloseBidding === false
                  ? "Manual close"
                  : "Auto · " + bidSeconds + " s"}
              </Badge>
            )}
            <time>
              <CountdownLabel />
            </time>
          </div>
          <div className="hd-tools">
            <TabRefresh label="Auction room" reload={()=>app.refreshAuction()}/>
            {admin && (
              <button
                className="ad-btn"
                aria-label="Auction settings"
                title="Auction settings"
                onClick={() => dialog("Settings")}
              >
                <Settings2 />
              </button>
            )}
            <AudioToggle compact />
            <button
              className="ad-btn"
              title="Change theme"
              aria-label="Change theme"
              onClick={onTheme}
            >
              {bright ? <Moon /> : <Sun />}
            </button>
            <button
              className="ad-btn"
              onClick={toggleFullscreen}
            >
              <Maximize />
              <span className="sr-only">Full screen</span>
            </button>
            {!mine && (
              <a className="ad-btn" href={admin ? setupUrl : "/"}>
                <X /> Exit room
              </a>
            )}
          </div>
        </div>
        {mine && live && <PauseRequests/>}
        {admin && status !== "Completed" && (
          <div className="hd-room-actions">
            {lobby && (
              <a className="hd-setup" href={setupUrl}>
                {needsSetup && (
                  <>
                    <Lock />
                    Complete setup to start
                  </>
                )}{" "}
                <strong>Auction setup</strong>
                <ArrowRight />
              </a>
            )}
            {lobby && !needsSetup && (
              <button
                className="ad-btn ad-go"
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
                  title="Pause or resume · Shift + P" aria-keyshortcuts="Shift+P"
                  disabled={live && !!app.rtmState?.active}
                >
                  {paused ? "Resume" : "Pause"}
                </button>
                <button
                  className="ad-btn"
                  disabled={hasActiveLot}
                  onClick={() => dialog("Finish auction")}
                >
                  Finish auction
                </button>
                {hasActiveLot && queued.length > 0 && settings.autoOpenNext !== false && (
                  <button
                    type="button"
                    className="ad-btn ad-danger"
                    disabled={stopping || !!app.rtmState?.active}
                    title={app.rtmState?.active ? "Wait for the RTM decision" :
                      "Finish this player and hold the rest in Custom queue"}
                    onClick={stopQueue}
                  >
                    <Square size={14} /> {stopping ? "Stopping…" : "Stop auto"} ({queued.length})
                  </button>
                )}
              </>
            )}
            {(live || paused) && last && (
              <button
                className="ad-btn"
                disabled={
                  app.isTimerRunning ||
                  (!!app.currentBids.length && p?.status !== "sold") ||
                  !!app.rtmState
                }
                onClick={() => dialog("Undo")}
              >
                Undo last result
              </button>
            )}
          </div>
        )}
      </header>
      {navigation}
      {role==="spectator" && <div className="hd-follow ad-wrap" style={followed?colors(followed):undefined}>
        <label>Follow a team
          <select value={followed?followed.id:""} onChange={e=>setFavorite(e.target.value)}>
            <option value="">All franchises</option>
            {clubs.map(f=><option key={f.id} value={f.id}>{teamName(f)}</option>)}
          </select>
        </label>
        {followed && <>
          <Crest team={followed}/>
          <span><strong>{money(followed.remainingPurse)}</strong> left</span>
          <span>{roster(players,followed).length}/{settings.maxSquadSize} players</span>
          <strong role="status">{leader===followed && opened && bid?"Leading at "+money(bid.amount)
            :purchases[0]?.franchiseId===followed.id?"Latest purchase · "+purchases[0].playerName:""}</strong>
          <button className="ad-btn" onClick={()=>{view(followed.id);dialog("Squad")}}>View squad</button>
        </>}
      </div>}
      {admin && <PauseRequests/>}
      <OwnerAlert inRoom/>
      {app.roomIssue && (
        <div role="alert" className="ad-note">
          {app.roomIssue}{" "}
          <button onClick={() => location.reload()}>Retry</button>
        </div>
      )}
      {pendingTrades > 0 && (
        <a href="#trades" className="ad-note">
          {pendingTrades} pending {pendingTrades === 1 ? "trade" : "trades"} · Review →
        </a>
      )}
      {admin && lobby && app.tradeOffers.some((t) => t.status === "pending") && (
        <a href="#trades" className="ad-note">
          Resolve pending trades before starting →
        </a>
      )}
      <div className="pitch">
        {rail(clubs.slice(0, split))}
        <section
          className={"pitch-center" + (isIPL(settings) ? " hd-ipl" : "")}
          data-player={opened || undefined}
        >
          <AuctionAnnouncementOverlay />
          {paused && <Badge>Paused by the auctioneer</Badge>}
          {opened ? (
            <>
              <div className="ad-wrap">
                <Badge>{app.rtmState?.active ? "RIGHT TO MATCH" : "LIVE LOT"}</Badge>
                {app.rtmState?.active && <span role="status">
                  {app.rtmState.answer ? "Confirming decision…" :
                    "Waiting for " + (app.rtmState.stage === "awaiting_raise"
                      ? app.rtmState.highestBidderFranchiseName : app.rtmState.originalFranchiseName)}
                </span>}
                {settings.openedAt && (
                  <CountdownLabel from={settings.openedAt} />
                )}
                <span>{available.length} remaining</span>
                <span className="ad-grow" />
                {admin ? (
                  editQueue
                ) : (
                  (settings.openingQueue?.length || 0) + " queued"
                )}
              </div>
              <div className="duel">
                <div className="hd-lot" style={playerColors(p)}>
                  <Photo p={p} />
                  <div>
                    <h1>{p.name}</h1>
                    {wish && <span className="hd-wish-live"><Heart fill="currentColor" size={16}/>
                      Wishlist{wish.maxIntendedBid ? " · Target " + money(wish.maxIntendedBid) : ""}
                    </span>}
                    <div className="ad-wrap">
                      <Badge>
                        {roles[p.primaryRole]} {p.primaryRole}
                      </Badge>
                      {p.isUncapped && <Badge>Uncapped</Badge>}
                    </div>
                    <p>{p.nationality}</p>
                    <p>{p.battingStyle}</p>
                    <p>{p.bowlingStyle}</p>
                    <small>BASE PRICE</small> <b>{money(p.basePrice)}</b>
                  </div>
                </div>
                <div
                  className="bid-panel"
                  data-urgent={live && app.isTimerRunning && timer<=5 && timer>0}
                  style={leader ? colors(leader) : undefined}
                >
                  <small>{bid ? "CURRENT BID" : "OPENS AT"}</small>
                  <h1 key={bid?.id || p.id} aria-live="polite">{money(bid?.amount || p.basePrice)}</h1>
                  <div
                    className="hd-clock"
                    style={
                      {
                        "--progress":
                          Math.min(
                            100,
                            (timer / bidSeconds) * 100,
                          ) + "%",
                      } as React.CSSProperties
                    }
                  >
                    {leader ? <Crest team={leader} /> : <Gavel />}
                    {app.rtmState?.active ? <DecisionClock deadline={app.rtmState.expiresAt}/> : <b>{timer}</b>}
                  </div>
                  <b>{leader?.name || "Awaiting a bid"}</b>
                  {leader && leader === mine && <span>Your team leads</span>}
                </div>
              </div>
              {!app.rtmState?.active && <div
                className="hd-time"
                data-urgent={live && app.isTimerRunning && timer<=5 && timer>0}
                style={leader ? colors(leader) : undefined}
              >
                <div className="ad-wrap">
                  <strong className="ad-grow" role="status" data-call={call || undefined}>
                    {app.isTimerRunning
                      ? call || "BIDDING TIME"
                      : paused
                        ? "PAUSED"
                        : "AWAITING AUCTIONEER"}
                  </strong>
                  <b>{timer} s</b>
                </div>
                <progress value={timer} max={bidSeconds} />
                {blockedReason && <div className="hd-bid-warning" role="status">{blockedReason}</div>}
                {mine && !blockedReason && myStatus !== "out" && (
                  <div>
                    {leader === mine ? "Currently leading" : "Next offer"} ·{" "}
                    {money(leader === mine && bid ? bid.amount : next)} ·
                    Balance after bid{" "}
                    {money(
                      mine.remainingPurse -
                        (leader === mine && bid ? bid.amount : next),
                    )}
                  </div>
                )}
              </div>}
              {admin && !app.rtmState?.active && (
                <div className="ad-wrap">
                  {live && !app.isTimerRunning && !app.rtmState && (
                    <button className="ad-btn" onClick={app.reopenBidding}>
                      Reopen bidding
                    </button>
                  )}
                  <button
                    disabled={!live || !bid || !!app.rtmState}
                    className="ad-btn ad-go"
                    onClick={() => {soundEngine.unlock();app.finalizePlayer(true)}}
                  >
                    Sell {leader && "to " + teamName(leader)}
                  </button>
                  <button
                    className="ad-btn"
                    disabled={!live || !!bid || !!app.rtmState}
                    onClick={() => app.finalizePlayer(false)}
                  >
                    Unsold
                  </button>
                </div>
              )}
              {mine && !app.rtmState?.active && (
                <div className="ad-wrap">
                  <button
                    className="ad-btn ad-go ad-grow"
                    disabled={bidDisabled || !!blockedReason}
                    onClick={async () => {
                      try {
                        const r = await app.placeBid(mine.id, next);
                        notice(r.success ? "" : r.message);
                      } catch {
                        notice("Bid confirmation failed. Check the latest bid before trying again.");
                      }
                    }}
                  >
                    {app.bidPending
                      ? "Confirming…"
                      : myStatus === "out"
                        ? "Out"
                        : leader === mine
                          ? "You lead"
                          : "Bid " + money(next)}
                  </button>
                  <button
                    className="ad-btn"
                    disabled={bidDisabled || myStatus === "skipped"}
                    onClick={() => app.skipCurrentPlayer()}
                  >
                    {myStatus === "skipped" ? "Skipped" : "Skip"}
                  </button>
                  <button
                    className="ad-btn"
                    disabled={bidDisabled}
                    onClick={() => app.outCurrentPlayer()}
                  >
                    Out
                  </button>
                </div>
              )}
              {app.currentBids.length > 0 && (
                <details>
                  <summary>Bid history · {app.currentBids.length}</summary>
                  {app.currentBids
                    .slice()
                    .reverse()
                    .map((b, i) => (
                      <div className="ad-wrap" key={i}>
                        <span className="ad-grow">
                          {franchises.find((f) => f.id === b.franchiseId)?.name}
                        </span>
                        <b>{money(b.amount)}</b>
                      </div>
                    ))}
                </details>
              )}
            </>
          ) : !lobby && status !== "Completed" ? (
            <div className="wait-copy hd-next-block">
              <small>{paused ? "AUCTION PAUSED" : "ON THE BLOCK"}</small>
              <h1>WAITING FOR THE NEXT PLAYER</h1>
              <p>
                {admin
                  ? "Start a category from Player openings, or open a player yourself."
                  : "The auctioneer will open the next player shortly."}
              </p>
              <div className="ad-wrap hd-counts">
                {roleList.map((r, i) => (
                  <span key={r}>
                    {roles[r]}{" "}
                    <b>{counts.get(r)??0}</b>{" "}
                    {["Batters", "Bowlers", "All-rounders", "Keepers"][i]}
                  </span>
                ))}
                <span>
                  <b>{available.length}</b> of {players.length} to come
                </span>
              </div>
              {admin && (
                <>
                  <div className="ad-wrap">
                    <button
                      disabled={!live || hasActiveLot}
                      className="ad-btn ad-go"
                      onClick={() => dialog("Manage player openings")}
                    >
                      <Zap /> Player openings
                    </button>
                    <button
                      disabled={!live || hasActiveLot}
                      className="ad-btn"
                      onClick={() => dialog("Open a player")}
                    >
                      <RefreshCw /> Open a player
                    </button>
                  </div>
                  {editQueue}
                  {last && (
                    <div className="hd-last-result">
                      <span className="hd-last-tick">✓</span>
                      <span>
                        {last.type === "sold" ? (
                          <>
                            Last sale: <strong>{last.playerName}</strong> to{" "}
                            <strong>{last.franchiseName}</strong> for{" "}
                            {money(last.amount || 0)}
                          </>
                        ) : (
                          <>
                            Last result: <strong>{last.playerName}</strong> went unsold
                          </>
                        )}
                      </span>
                      <button
                        type="button"
                        className="hd-undo-link"
                        disabled={
                          app.isTimerRunning ||
                          (!!app.currentBids.length && p?.status !== "sold") ||
                          !!app.rtmState
                        }
                        onClick={() => dialog("Undo")}
                      >
                        Undo
                      </button>
                    </div>
                  )}
                  {!!queued.length && (
                    <div className="hd-next-strip">
                      <small>UP NEXT</small>
                      <div className="ad-wrap">
                        {queued.slice(0, 2).map((x) => (
                          <span key={x.id}>
                            <Photo p={x} />
                            {x.name}
                          </span>
                        ))}
                      </div>
                      <button
                        className="ad-btn"
                        disabled={!live || !!p}
                        onClick={() => app.openRun(queued.map(player=>player.id))}
                      >
                        <Play /> Open {queued[0].name}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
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
                  {unsoldCount} unsold
                </p>
                {admin && lobby && (
                  <div className="hd-preflight">
                    <small>BEFORE THE FIRST BID</small>
                    <strong>{readyCount} of {franchises.length} teams ready · {online} online</strong>
                    {readyCount<franchises.length && <p>Waiting for {clubs.filter(t=>!ready.has(t.id)).map(code).join(", ")}</p>}
                    <strong>1 · Player order</strong>
                    <p>
                      {settings.customQueue?.length
                        ? settings.customQueue.length + " players queued."
                        : "Build a queue or open players by category."}
                    </p>
                    <div className="ad-wrap">
                      <button
                        className="ad-btn"
                        onClick={() => dialog("Open a player")}
                      >
                        <Tag /> Build queue
                      </button>
                      <button
                        className="ad-btn"
                        onClick={() => dialog("Manage player openings")}
                      >
                        Choose category
                      </button>
                    </div>
                    <strong>
                      2 · Automatic close{" "}
                      {settings.autoCloseBidding === false
                        ? "· Off"
                        : "· " + bidSeconds + " s"}
                    </strong>
                    <button
                      className="ad-btn"
                      onClick={() => dialog("Settings")}
                    >
                      Configure bidding
                    </button>
                    <strong>3 · Display and sound</strong>
                    <div className="ad-wrap">
                      <button
                        className="ad-btn"
                        onClick={toggleFullscreen}
                      >
                        Full screen
                      </button>
                      <AudioToggle />
                    </div>
                  </div>
                )}
                {lobby && mine && <div className="ad-wrap">
                  <button className="ad-btn ad-go" disabled={sending || (!joined && !issue)}
                    aria-pressed={ready.has(mine.id)} onClick={toggleReady}>
                    {sending?"Updating…":ready.has(mine.id)?"✓ Ready · Undo":"I'm ready"}
                  </button>
                  <span role="status">{issue || readyCount+" of "+franchises.length+" teams ready"}</span>
                </div>}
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
                    teamName(f) + (ready.has(f.id) ? " · Ready" : isHere ? " · In the room" : " · Offline");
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
                      <b>{code(f)}{ready.has(f.id)?" ✓":""}</b>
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
      {purchases.length>0 && <section className="hd-recent" aria-label="Latest sales">
        <strong>Latest sales</strong>
        {purchases.map(e=><span key={e.id}>{e.playerName} · {e.franchiseName} <b>{money(e.amount||0)}</b></span>)}
      </section>}
      <div className="ad-duo">
        <section className="ad-inset">
          <div className="ad-line">
            <h3 className="ad-grow">Player pool</h3>
            <button className="ad-btn" onClick={() => dialog("Browse")}>
              Browse
            </button>
          </div>
          {roleList.map((r) => {
            const n = counts.get(r)??0;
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
          {!activity.length && <p>Waiting for the first action.</p>}
          <div className="hd-room-log" role="log" aria-label="Room activity">
          {activity.map((e) => (
              <div className="ad-row ad-line" key={e.id} data-visit={"entered" in e ? e.entered?"in":"out":undefined}>
                <small>{new Date(e.timestamp).toLocaleTimeString()}</small>
                {e.description}
              </div>
            ))}
          </div>
        </section>
      </div>
      {mode && (
        <Dialog
          title={
            mode === "Squad" && team
              ? teamName(team)
              : mode === "Undo"
                ? "Undo last result"
                : mode === "Settings"
                  ? "Auction settings"
                  : mode === "Browse"
                    ? "Still to come"
                    : mode
          }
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
                    {t.shortName} · {ready.has(t.id)?"Ready":present.has(t.id)?"Online":"Offline"}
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
          ) : mode === "Squad" && team ? (
            <SquadSheet team={team} clubs={clubs} select={(f) => view(f.id)} />
          ) : mode === "Undo" && last ? (
            <>
              <strong>
                {last.playerName} ·{" "}
                {last.type === "sold"
                  ? last.franchiseName + " · " + money(last.amount || 0)
                  : "Unsold"}
              </strong>
              <p>
                The player returns to the custom queue at base price. Open them manually when ready.
              </p>
              {last.type === "sold" && (
                <p>
                  {last.franchiseName} will get the squad slot and{" "}
                  {money(last.amount || 0)} back.
                </p>
              )}
              <small>
                Your name and this reversal will appear in the room activity.
              </small>
              <div className="ad-actions">
                <button className="ad-btn" onClick={close}>
                  Cancel
                </button>
                <button
                  className="ad-btn ad-danger"
                  onClick={() => {
                    const result = app.undoLastAuctionResult();
                    close();
                    notice(result.message);
                  }}
                >
                  Undo {last.type === "sold" ? "sale" : "result"}
                </button>
              </div>
            </>
          ) : mode === "Settings" ? (
            <RoomSettings close={close} />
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
  const money = leagueMoney(settings);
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

"use client";

import { playerColors } from "@/components/PlayerIdentity";
import { useEffect, useMemo, useRef, useState } from "react";
import { visibleInAuction } from "@/lib/platform";
import Link from "next/link";
import {
  Plus,
  Gavel,
  LayoutGrid,
  ChevronRight,
  Timer,
  Shield,
  Users,
  BookOpen,
  FileSignature,
  ArrowLeftRight,
  Trophy,
  UserRound,
  Target,
} from "lucide-react";
import { useAuction } from "@/context/AuctionContext";
import {
  useMotionPreference,
  usePreference,
} from "@/components/HammerdownFrame";
import {
  DeskContext,
  code,
  colors,
  money,
  roster,
  signed,
  stamp,
  teamName,
  type Popup,
} from "../admin/model";
import { Badge, Crest, PanelTitle, Photo } from "../admin/ui";
import { DownloadMenu, Rosters, RosterDialog, Trades } from "../admin/Rosters";
import { Rules, RulesDialog } from "../admin/Rules";
import { PlayerList, Room } from "./Room";
import { SaleAudio } from "@/components/AuctionAnnouncementOverlay";
import { RtmModal } from "@/components/RtmModal";
import { AccountBar } from "@/components/AccountBar";
import { SurfaceMotion } from "@/components/SurfaceMotion";
import { Standings } from "./Standings";
import { PauseRequests, OwnerAlert } from "@/components/PauseRequests";

import type { Franchise } from "@/types/auction";
import "../admin/admin.css";
import { stadiumSurface } from "@/lib/stadiumSurface";
import "./room.css";
import "../admin/desk-refresh.css";
import { currency, leagueLogo } from "@/data/ipl";
import { ViewerEntry } from "./ViewerEntry";
import { OwnerDashboard } from "./OwnerDashboard";
import { matchesViewerLink } from "@/lib/viewer";
import { hasCompleteSquad, leagueMoney, roleList } from "../admin/model";

const tabIcons: Record<string, typeof Shield> = {
  room: Gavel,
  squad: Shield,
  xi: Target,
  players: Users,
  rules: BookOpen,
  signings: FileSignature,
  trades: ArrowLeftRight,
  teams: UserRound,
  results: Trophy,
};
const tabs = {
  room: "Auction room",
  squad: "My squad",
  xi: "Playing XI",
  players: "Players",
  rules: "Rules",
  signings: "Pre-auction signings",
  trades: "Trades",
  teams: "Teams",
  results: "Results",
};
export default function Auction() {
  const app = useAuction();
  const {
    settings,
    players: rawPlayers,
    franchises,
    tradeOffers,
    activeFranchise: mine,
    auctionStatus,
    role,
    authReady,
  } = app;
  const money = leagueMoney(settings);
  const liveId=["Live","Paused"].includes(auctionStatus) ? app.currentPlayer?.id : undefined;
  const players=useMemo(()=>rawPlayers.filter(p=>visibleInAuction(p,liveId)),[rawPlayers,liveId]);
  const room = { settings, players, franchises, tradeOffers };
  const [requestedTab, setTab] = useState("room"),
    [feedback, notice] = useState("");
  const xiReady = role !== "admin" || auctionStatus==="Completed" || hasCompleteSquad(room);
  const dashboard = requestedTab === "dashboard" && role === "team_owner" && !!mine;
  const tab = requestedTab === "dashboard" && !dashboard ? "room" :
    requestedTab==="xi" && !xiReady ? "squad" : requestedTab;
  const [popup, setPopup] = useState<Popup | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const [xiRevision,refreshXI]=useState(0);
  const unsavedXI=useRef(false);
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    const room = nav.querySelector<HTMLElement>(".hd-room-tab");
    if (active === room) {
      nav.scrollLeft = 0;
      return;
    }
    nav.scrollLeft += active.getBoundingClientRect().left - nav.getBoundingClientRect().left
      - (nav.clientWidth + (room?.offsetWidth ?? 0) - active.offsetWidth) / 2;
  }, [tab, authReady, role]);
  const { moving } = useMotionPreference();
  const [bright, setBright] = usePreference("hammerdown.bright", false);
  useEffect(() => {
    const sync = () => {
      const key = location.hash.slice(1);
      setTab(key === "dashboard" || Object.hasOwn(tabs, key) ? key : "room");
      window.scrollTo(0,0);
      notice("");
      setPopup(null);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const locked = !["Ready", "Configuration", "Draft"].includes(auctionStatus);
  const close = () => {
    setPopup(null);
    notice("");
  };
  const save = (changes: Partial<typeof room>) => {
    if (role === "admin" && !locked && changes.settings)
      app.updateSettings(changes.settings);
    close();
  };
  const pending = tradeOffers.filter(
    (t) => t.status === "pending" && t.toFranchiseId === mine?.id,
  ).length;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 6500);
    return () => clearTimeout(timer);
  }, []);
  if (!authReady)
    return (
      <main className="hd ad ad-empty">
        {slow ? (
          <button className="ad-btn" onClick={() => location.reload()}>
            Slow connection · Retry
          </button>
        ) : (
          "Opening the lobby…"
        )}
      </main>
    );
  const admin = role === "admin";
  const compact = tab === "room";
  if (role==="spectator" && (typeof window==="undefined" || !matchesViewerLink(location.href,settings,location.origin)))
    return <ViewerEntry settings={settings} issue={app.roomIssue || undefined}/>;
  if (settings.deleted)
    return (
      <main className="hd ad ad-empty">
        <h2>No active auction</h2>
        <Link className="ad-btn" href={admin ? "/admin" : "/#login"}>
          {admin ? "Dashboard" : "Back to Hammerdown"}
        </Link>
      </main>
    );
  const liveRoom = auctionStatus === "Live" || auctionStatus === "Paused";
  const counts: Record<string, string | number> = {
    squad: mine ? roster(players, mine).length : franchises.length,
    players: players.length,
    rules: "4/4",
    signings: players.filter(signed).length,
    trades: tradeOffers.length,
    teams: franchises.length,
    results: players.filter((p) => p.status === "sold").length,
  };
  const navigation = (
    <nav ref={navRef} className="ad-tabs" aria-label="Auction room tabs">
      {Object.entries(tabs)
        .filter(([key]) => key !== "xi" || xiReady)
        .map(([key, label]) => {
          const Icon = tabIcons[key];
          return (
            <button
              key={key}
              className={key === "room" ? "hd-room-tab" : undefined}
              aria-pressed={tab === key}
              onClick={() => (location.hash = key)}
            >
              <Icon />{" "}
              {key === "squad" && !mine
                ? "Squads"
                : key === "xi" && !mine
                  ? "Playing XIs"
                  : label}{" "}
              {counts[key] !== undefined && (
                <small className="hd-count">{counts[key]}</small>
              )}
            </button>
          );
        })}
    </nav>
  );
  return (
    <div
      className="hd ad stadium"
      data-room={compact}
      style={stadiumSurface(role === "team_owner" ? mine : undefined)}
      data-theme={bright ? "bright" : "dark"}
      data-motion={moving ? "on" : "off"}
    >
      <SurfaceMotion />
      <SaleAudio/>
      <DeskContext.Provider
        value={{
          room,
          reload:async()=>{
            if(tab==="xi" && mine && unsavedXI.current)throw Error("Save your XI before refreshing.");
            await app.refreshAuction(tab==="players");
            if(tab==="xi" && mine && !unsavedXI.current)refreshXI(i=>i+1);
          },
          locked: locked || (role !== "admin" && role !== "team_owner"),
          active: true,
          notice,
          feedback,
          show: (kind, opts) => {
            notice("");
            setPopup({ kind, ...opts });
          },
          close,
          save,
          changeTab: (t) =>
            (location.hash =
              t === "Squads" ? "squad" : t === "Playing XIs" ? "xi" :
              t === "Pre-auction signings" ? "signings" : t.toLowerCase()),
          invites: {},
          setInvite: () => {},
          activate: () => (location.hash = "room"),
        }}
      >
        <main className={compact ? "arena-wide" : "ad-main"}>
          {!compact && (
            <AccountBar room>
              {dashboard && <a href="#room" className="ad-btn"><Gavel/> Auction room</a>}
              <span className="ad-grow" />
              <span className="hd-indicator" data-lit={auctionStatus === "Live"}>{locked ? auctionStatus : "Lobby"}</span>
              <span className="hd-indicator" data-lit={app.isCloudConnected && !app.roomIssue}>
                {app.roomIssue ? "Local only" : app.isCloudConnected ? "Connected" : "Connecting…"}
              </span>
              {role === "team_owner" && mine && !dashboard && (
                <a href="#dashboard" className="ad-btn"><LayoutGrid/> Dashboard</a>
              )}
              {admin && (
                <Link href="/admin" className="ad-btn"><LayoutGrid/>
                  Dashboard
                </Link>
              )}
            </AccountBar>
          )}
          {!compact && app.roomIssue && (
            <p className="ad-note" role="status">
              {app.roomIssue}{" "}
              <button onClick={() => location.reload()}>Retry</button>
            </p>
          )}
          {mine && !compact && !liveRoom && !dashboard && (
            <section
              className="ad-banner ad-themed ad-wrap hd-owner-banner"
              style={colors(mine)}
            >
              <div className="hd-beams" aria-hidden="true">
                <i />
                <i />
              </div>
              <Crest team={mine} />
              <div className="ad-grow">
                <Badge>Team owner · {mine.ownerName}</Badge>
                <h1>{teamName(mine)}</h1>
                <div className="ad-wrap">
                  <img
                    className="ad-psl"
                    src={leagueLogo(settings)}
                    alt={settings.season}
                  />
                  <strong>{settings.name}</strong>
                  <Badge>{auctionStatus}</Badge>
                </div>
                <small>
                  {stamp(settings.scheduledStartTime)} · {currency(settings)}
                </small>
              </div>
              <a href="#room" className="ad-btn ad-go">
                <Gavel />
                {locked ? "Join the auction" : "Open the lobby"} →
              </a>
            </section>
          )}
          {!compact && liveRoom && <RoomSummary />}
          {!compact && mine && app.rtmState?.active && <RtmModal />}
          {!compact && pending > 0 && tab !== "trades" && (
            <a href="#trades" className="ad-note ad-line">
              {pending} {pending === 1 ? "trade" : "trades"} awaiting your response · Review →
            </a>
          )}
          {!compact && !dashboard && navigation}
          {!compact && admin && <PauseRequests/>}
          {!compact && <OwnerAlert/>}
          <section key={tab} className="ad-panel">
            {dashboard && mine ? (
              <OwnerDashboard team={mine}/>
            ) : tab === "results" ? (
              <Standings />
            ) : tab === "players" ? (
              <PlayerList />
            ) : tab === "rules" ? (
              <Rules />
            ) : tab === "trades" ? (
              <Trades />
            ) : tab === "signings" ? (
              <Rosters tab="Pre-auction signings" />
            ) : tab === "squad" ? (
              <Rosters tab="Squads" />
            ) : tab === "xi" ? (
              mine ? (
                <Lineup key={mine.id + settings.id + xiRevision} team={mine} unsaved={unsavedXI} />
              ) : (
                <Rosters tab="Playing XIs" />
              )
            ) : tab === "teams" ? (
              <>
                <PanelTitle
                  title={mine ? "My teams" : "Teams"}
                  count={franchises.length}
                />
                <div className="ad-teams">
                  {franchises.map((f) => (
                    <article
                      key={f.id}
                      className="ad-themed ad-team"
                      style={colors(f)}
                    >
                      <Crest team={f} />
                      <h3>{teamName(f)}</h3>
                      <Badge>
                        {code(f)} · {roster(players, f).length} players
                      </Badge>
                      <strong>{money(f.remainingPurse)}</strong>
                      <small>{f.isClaimed ? f.ownerName : "No owner"}</small>
                      {mine?.id === f.id && (
                        <a className="ad-btn ad-go" href="#squad">
                          My squad →
                        </a>
                      )}
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <Room
                navigation={navigation}
                bright={bright}
                onTheme={() => setBright(!bright)}
                pendingTrades={pending}
              />
            )}
          </section>
          {popup?.kind === "lock" && admin && !locked ? (
            <RulesDialog popup={popup} />
          ) : (
            popup && <RosterDialog popup={popup} />
          )}
          {feedback && !popup && !compact && (
            <button role="alert" className="ad-toast" onClick={close}>
              {feedback} ×
            </button>
          )}
        </main>
      </DeskContext.Provider>
    </div>
  );
}

function RoomSummary() {
  const { auctionStatus, currentPlayer, highestBid, isTimerRunning, timer, activeFranchise, settings, rtmState } = useAuction();
  const player = currentPlayer && ["live", "upcoming"].includes(currentPlayer.status) ? currentPlayer : null;
  const bid = player && highestBid?.playerId === player.id ? highestBid : null;
  const paused = auctionStatus === "Paused";
  const money = leagueMoney(settings);
  const state = paused ? "Paused" : rtmState?.active ? "Right to match" : player && !isTimerRunning ? "Bidding closed" : "Live";
  return (
    <a className="hd-room-summary" href="#room" title="Return to the auction room" style={activeFranchise && colors(activeFranchise)}>
      {player ? <Photo p={player}/> : activeFranchise ? <Crest team={activeFranchise}/> : <Gavel/>}
      <div>
        <small><i data-live={!paused}/>{state} · {activeFranchise ? code(activeFranchise) : settings.name}</small>
        <strong>{player?.name || "Waiting for the next player"}</strong>
      </div>
      {player && <div>
        <small>{bid ? bid.franchiseName : "Base price"}</small>
        <strong>{money(bid?.amount ?? player.basePrice)}</strong>
      </div>}
      {player && isTimerRunning && !paused && <b data-urgent={timer <= 5}><Timer size={16}/>{timer}s</b>}
      <span><span>Auction room</span><ChevronRight size={18}/></span>
    </a>
  );
}

function Lineup({ team,unsaved }: { team: Franchise;unsaved:React.MutableRefObject<boolean> }) {
  const { players, ownerAction, settings } = useAuction();
  const pool = roster(players, team);
  const byId = new Map(pool.map((p) => [p.id, p]));
  const [slots, setSlots] = useState(() =>
    Array.from(
      { length: 11 },
      (_, i) => (team.xiSlots ?? team.playingXI)?.[i] || "",
    ),
  );
  const ids = slots.map((id) => (byId.has(id) ? id : ""));
  const [target, setTarget] = useState<number | null>(null);
  const [ground,setGround]=useState(false);
  const [captain, c] = useState(team.captainId),
    [vice, v] = useState(team.viceCaptainId);
  const [message, note] = useState("");
  const [saving, wait] = useState(false);
  useEffect(()=>{
    unsaved.current=saving || captain!==team.captainId || vice!==team.viceCaptainId ||
      slots.some((id,i)=>id!==((team.xiSlots??team.playingXI)?.[i]||""));
    return ()=>{unsaved.current=false};
  },[team,captain,vice,slots,saving,unsaved]);
  const chosen = ids.filter(Boolean).map((id) => byId.get(id)!);
  const bench = pool.filter((p) => !ids.includes(p.id));
  const selected = target === null ? undefined : byId.get(ids[target]);
  const remove = (id: string) => {
    setSlots(ids.map(x => x === id ? "" : x));
    if (captain === id) c(undefined);
    if (vice === id) v(undefined);
    setTarget(null);
    note("");
  };
  const place = (id: string, index: number) => {
    if (saving || index < 0 || index > 10 || !byId.has(id)) return;
    const next = ids.slice(),
      previous = next.indexOf(id);
    if (previous >= 0) next[previous] = next[index];
    else if (next[index]) {
      if (!ground) return;
      if (next[index] === captain) c(undefined);
      if (next[index] === vice) v(undefined);
    }
    next[index] = id;
    setSlots(next);
    setTarget(null);
    note("");
  };
  const drag = (e: React.DragEvent, id: string) =>
    e.dataTransfer.setData("text/plain", id);
  const save = async () => {
    wait(true);
    try {
      const error = await ownerAction({
        op: "lineup",
        slots: ids,
        captain: captain && ids.includes(captain) ? captain : undefined,
        vice: vice && ids.includes(vice) ? vice : undefined,
      });
      note(error || "Saved at " + new Date().toLocaleTimeString());
    } catch {
      note("Could not save your XI. Check your connection and try again.");
    } finally {
      wait(false);
    }
  };
  return (
    <>
      <PanelTitle title="Playing XI" count={chosen.length}>
        <div className="ad-switch" role="group" aria-label="Playing XI view">
          <button aria-pressed={!ground} onClick={()=>{setGround(false);setTarget(null)}}>Batting order</button>
          <button aria-pressed={ground} onClick={()=>{setGround(true);setTarget(null)}}>Ground view</button>
        </div>
      </PanelTitle>
      <fieldset className="hd-xi-board" disabled={saving} aria-busy={saving}>
        <section className="ad-themed ad-sign" style={colors(team)}>
          <div className="ad-line">
            <Crest team={team} />
            <div>
              <h3>{teamName(team)}</h3>
              <small>{ground?"GROUND VIEW":"BATTING ORDER"}</small>
            </div>
          </div>
          <div className="ad-wrap">
            <Badge>Players {chosen.length}/11</Badge>
            <Badge>
              Overseas {chosen.filter((p) => p.isOverseas).length}/{settings.maxOverseasPlayingXI ?? 4}
            </Badge>
            <Badge>
              Keepers{" "}
              {chosen.filter((p) => p.primaryRole === "Wicketkeeper").length}
            </Badge>
            <Badge>Uncapped {chosen.filter((p) => p.isUncapped).length}</Badge>
            <Badge>
              Captain ·{" "}
              {chosen.find((p) => p.id === captain)?.name || "Unassigned"}
            </Badge>
            <Badge>
              Vice · {chosen.find((p) => p.id === vice)?.name || "Unassigned"}
            </Badge>
          </div>
          {ground ? <>
            <div className="hd-ground" aria-label="Playing XI positions">
              <svg className="hd-field-lines" viewBox="0 0 600 620" preserveAspectRatio="none" aria-hidden="true" fill="none">
                <ellipse cx="300" cy="310" rx="295" ry="305" stroke="var(--tone)" strokeWidth="4" strokeDasharray="14 5" opacity=".6"/>
                <ellipse cx="300" cy="310" rx="277" ry="285" stroke="#eeffd6" strokeWidth="2.5" opacity=".84"/>
                <rect x="152" y="114" width="296" height="392" rx="148" stroke="#eeffd6" strokeWidth="2" strokeDasharray="7 6" opacity=".65"/>
                <rect x="256" y="221" width="88" height="178" rx="4" fill="#94af57" opacity=".6"/>
                <rect x="274" y="230" width="52" height="160" fill="#dcb97c"/>
                <path stroke="white" strokeWidth="2" d="M269 252h62m-57 -12h52m-45 -5v23m38 -23v23M269 368h62m-57 12h52m-45 -18v23m38 -23v23"/>
                <path stroke="#663e20" strokeWidth="4" strokeLinecap="round" d="M295 240h10m-10 140h10"/>
              </svg>
              {ids.map((id,i)=>{
                const player=byId.get(id);
                const badge=id && captain===id?"C":id && vice===id?"VC":player?.primaryRole==="Wicketkeeper"?"WK":"";
                return <button type="button" key={i} aria-pressed={target===i} data-filled={!!player} title={player?.name}
                  aria-label={"Position "+(i+1)+" · "+(player?.name||"Empty")+(badge?" · "+badge:"")}
                  draggable={!!player} onDragStart={e=>drag(e,id)} onDragOver={e=>e.preventDefault()}
                  onDrop={e=>{e.preventDefault();place(e.dataTransfer.getData("text/plain"),i)}}
                  onClick={()=>{
                    if(target===i)setTarget(null);
                    else if(target!==null && ids[target])place(ids[target],i);
                    else if(target!==null && id)place(id,target);
                    else setTarget(i);
                  }}>
                  <span className="hd-field-marker">
                    {player?<Photo p={player}/>:<Plus size={19}/>}
                    <b>{i+1}</b>
                    {badge && <em>{badge}</em>}
                  </span>
                  <strong>{player?.name||(target===i?"Choose player":"Add player")}</strong>
                </button>;
              })}
            </div>
            <div className="hd-field-actions ad-wrap">
              <div className="ad-grow" role="status">
                <strong>{selected?.name ?? (target===null?"Arrange your XI":"Position "+(target+1))}</strong>
                <small>{selected?"Tap another spot to move or swap.":target===null?"Select a spot or drag a player onto the field.":"Choose a player from your squad or the field."}</small>
              </div>
              {selected && <>
                <button className="ad-btn" aria-label="Captain" aria-pressed={captain===selected.id}
                  onClick={()=>{c(captain===selected.id?undefined:selected.id);if(vice===selected.id)v(undefined);note("")}}>C</button>
                <button className="ad-btn" aria-label="Vice-captain" aria-pressed={vice===selected.id}
                  onClick={()=>{v(vice===selected.id?undefined:selected.id);if(captain===selected.id)c(undefined);note("")}}>VC</button>
                <button className="ad-btn" onClick={()=>remove(selected.id)}>Remove</button>
              </>}
            </div>
          </> : ids.map((id, i) => {
            const p = byId.get(id);
            return (
              <div
                key={i}
                className={
                  "ad-row ad-wrap hd-slot" +
                  (p ? " hd-sweep hd-player-card" : " vacant")
                }
                style={p && playerColors(p)}
                draggable={!!p}
                onDragStart={(e) => drag(e, id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.getData("text/plain");
                  if (byId.has(dropped)) place(dropped, i);
                }}
              >
                <b className="hd-rank">{i + 1}</b>
                {p ? (
                  <>
                    <Photo p={p} />
                    <strong className="ad-grow">
                      {p.name} {p.isOverseas ? "✈" : p.isUncapped ? "✳" : ""}
                      <small>{p.primaryRole}</small>
                    </strong>
                    <button
                      aria-label={"Captain · " + p.name}
                      aria-pressed={captain === id}
                      onClick={() => {
                        c(captain === id ? undefined : id);
                        if (vice === id) v(undefined);
                        note("");
                      }}
                    >
                      C
                    </button>
                    <button
                      aria-label={"Vice-captain · " + p.name}
                      aria-pressed={vice === id}
                      onClick={() => {
                        v(vice === id ? undefined : id);
                        if (captain === id) c(undefined);
                        note("");
                      }}
                    >
                      VC
                    </button>
                    <button
                      disabled={!i}
                      onClick={() => place(id, i - 1)}
                      aria-label="Move up"
                    >
                      ↑
                    </button>
                    <button
                      disabled={i === 10}
                      onClick={() => place(id, i + 1)}
                      aria-label="Move down"
                    >
                      ↓
                    </button>
                    <button
                      aria-label={"Remove " + p.name}
                      onClick={() => remove(id)}
                    >
                      ×
                    </button>
                  </>
                ) : (
                  <button
                    className="ad-grow"
                    aria-pressed={target === i}
                    onClick={() => setTarget(target === i ? null : i)}
                  >
                    {target === i
                      ? "Choose from your squad"
                      : "Add at position " + (i + 1)}
                  </button>
                )}
              </div>
            );
          })}
        </section>
        <section className="ad-inset">
          <div className="ad-wrap">
            <h3 className="ad-grow">Squad</h3>
            <small>{bench.length} available</small>
          </div>
          {roleList.map((role) => {
            const group = bench.filter((p) => p.primaryRole === role);
            return (
              group.length > 0 && (
                <div key={role}>
                  <h4>
                    {role} <Badge>{group.length}</Badge>
                  </h4>
                  {group.map((p) => (
                    <div
                      className="ad-row ad-line hd-player-card hd-sweep"
                      style={playerColors(p)}
                      key={p.id}
                      draggable
                      onDragStart={(e) => drag(e, p.id)}
                    >
                      <Photo p={p} />
                      <strong className="ad-grow">{p.name}</strong>
                      <button
                        className="ad-btn"
                        disabled={chosen.length === 11 && !(ground && selected)}
                        onClick={() => place(p.id, target ?? ids.indexOf(""))}
                      >
                        {ground && selected ? "Replace #" + (target! + 1) : "+ Add" + (target !== null ? " at " + (target + 1) : "")}
                      </button>
                    </div>
                  ))}
                </div>
              )
            );
          })}
          {!bench.length && <p>No unselected players.</p>}
        </section>
      </fieldset>
      <div className="hd-save-line ad-inset ad-wrap">
        <span role="status" className="ad-grow">
          {message || "Choose any position or drag a player into the order."}
        </span>
        <button
          className="ad-btn"
          disabled={saving}
          onClick={() => {
            setSlots(Array(11).fill(""));
            setTarget(null);
            c(undefined);
            v(undefined);
            note("");
          }}
        >
          Clear
        </button>
        <DownloadMenu
          team={{ ...team, captainId: captain, viceCaptainId: vice }}
          pool={chosen}
          section="Playing XI"
        />
        <button className="ad-btn ad-go" disabled={saving} onClick={save}>
          {saving ? "Saving…" : "Save XI"}
        </button>
      </div>
    </>
  );
}

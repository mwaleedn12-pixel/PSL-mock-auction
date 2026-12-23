"use client";

import { playerColors } from "@/components/PlayerIdentity";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Gavel,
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
import { AccountBar } from "@/components/AccountBar";
import { SurfaceMotion } from "@/components/SurfaceMotion";
import { Standings } from "./Standings";

import type { Franchise } from "@/types/auction";
import "../admin/admin.css";
import { stadiumSurface } from "@/lib/stadiumSurface";
import "./room.css";
import "../admin/desk-refresh.css";
import { currency, leagueLogo } from "@/data/ipl";
import { leagueMoney, roleList } from "../admin/model";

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
    players,
    franchises,
    tradeOffers,
    activeFranchise: mine,
    auctionStatus,
    role,
    authReady,
  } = app;
  const money = leagueMoney(settings);
  const room = { settings, players, franchises, tradeOffers };
  const [tab, setTab] = useState("room"),
    [feedback, notice] = useState("");
  const [popup, setPopup] = useState<Popup | null>(null);
  const { moving } = useMotionPreference();
  const [bright, setBright] = usePreference("hammerdown.bright", false);
  useEffect(() => {
    const sync = () => {
      const key = location.hash.slice(1);
      setTab(Object.hasOwn(tabs, key) ? key : "room");
      if (key) window.scrollTo(0,0);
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
  const home = admin ? "/admin#" + settings.id : mine ? "/auction#teams" : "/";
  const compact = tab === "room";
  if (settings.deleted)
    return (
      <main className="hd ad ad-empty">
        <h2>No active auction</h2>
        <Link className="ad-btn" href={admin ? "/admin" : "/#login"}>
          {admin ? "Dashboard" : "Back to Hammerdown"}
        </Link>
      </main>
    );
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
    <nav className="ad-tabs" aria-label="Auction room tabs">
      {Object.entries(tabs)
        .filter(([key]) => !mine || compact || key !== "room")
        .map(([key, label]) => {
          const Icon = tabIcons[key];
          return (
            <button
              key={key}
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
      <DeskContext.Provider
        value={{
          room,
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
              t === "Pre-auction signings" ? "signings" : t.toLowerCase()),
          invites: {},
          setInvite: () => {},
          activate: () => (location.hash = "room"),
        }}
      >
        <main className={compact ? "arena-wide" : "ad-main"}>
          {!compact && (
            <AccountBar room>
              <span className="ad-grow" />
              <Badge>{locked ? auctionStatus : "Lobby"}</Badge>
              <Badge>
                {app.roomIssue
                  ? "Local only"
                  : app.isCloudConnected
                    ? "Connected"
                    : "Connecting…"}
              </Badge>
              {admin && (
                <Link href={home} className="ad-btn">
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
          {mine && !compact && (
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
          {!compact && pending > 0 && tab !== "trades" && (
            <a href="#trades" className="ad-note ad-line">
              {pending} trade awaiting your response · Review trade →
            </a>
          )}
          {!compact && navigation}
          <section key={tab} className="ad-panel">
            {tab === "results" ? (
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
                <Lineup key={mine.id + settings.id} team={mine} />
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
          {feedback && !popup && (
            <button role="alert" className="ad-toast" onClick={close}>
              {feedback} ×
            </button>
          )}
        </main>
      </DeskContext.Provider>
    </div>
  );
}

function Lineup({ team }: { team: Franchise }) {
  const { players, ownerAction } = useAuction();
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
  const [captain, c] = useState(team.captainId),
    [vice, v] = useState(team.viceCaptainId);
  const [message, note] = useState("");
  const [saving, wait] = useState(false);
  const chosen = ids.filter(Boolean).map((id) => byId.get(id)!);
  const bench = pool.filter((p) => !ids.includes(p.id));
  const place = (id: string, index: number) => {
    if (index < 0 || index > 10) return;
    const next = ids.slice(),
      previous = next.indexOf(id);
    if (previous >= 0) next[previous] = next[index];
    else if (next[index]) return;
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
    } finally {
      wait(false);
    }
  };
  return (
    <>
      <PanelTitle title="Playing XI" count={chosen.length} />
      <div className="hd-xi-board">
        <section className="ad-themed ad-sign" style={colors(team)}>
          <div className="ad-line">
            <Crest team={team} />
            <div>
              <h3>{teamName(team)}</h3>
              <small>BATTING ORDER</small>
            </div>
          </div>
          <div className="ad-wrap">
            <Badge>Players {chosen.length}/11</Badge>
            <Badge>
              Overseas {chosen.filter((p) => p.isOverseas).length}/4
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
          {ids.map((id, i) => {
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
                      onClick={() => {
                        setSlots(ids.map((x) => (x === id ? "" : x)));
                        if (captain === id) c(undefined);
                        if (vice === id) v(undefined);
                        note("");
                      }}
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
                        disabled={chosen.length === 11}
                        onClick={() => place(p.id, target ?? ids.indexOf(""))}
                      >
                        + Add {target !== null ? "at " + (target + 1) : ""}
                      </button>
                    </div>
                  ))}
                </div>
              )
            );
          })}
          {!bench.length && <p>No unselected players.</p>}
        </section>
      </div>
      <div className="hd-save-line ad-inset ad-wrap">
        <span role="status" className="ad-grow">
          {message || "Choose any position or drag a player into the order."}
        </span>
        <button
          className="ad-btn"
          onClick={() => {
            setSlots(Array(11).fill(""));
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

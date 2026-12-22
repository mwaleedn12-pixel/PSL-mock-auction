"use client";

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
import { validatePlayingXI } from "@/lib/rules";
import type { Franchise } from "@/types/auction";
import "../admin/admin.css";
import "./room.css";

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
  const room = { settings, players, franchises, tradeOffers };
  const [tab, setTab] = useState("room"),
    [feedback, notice] = useState("");
  const [popup, setPopup] = useState<Popup | null>(null);
  const { moving } = useMotionPreference();
  const [bright] = usePreference("hammerdown.bright", false);
  useEffect(() => {
    const sync = () => {
      const key = location.hash.slice(1);
      setTab(Object.hasOwn(tabs, key) ? key : "room");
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
  return (
    <div
      className="hd ad stadium"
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
          <AccountBar room home={() => (location.href = home)}>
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
          {app.roomIssue && (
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
                    src="/hammerdown/psl.png"
                    alt="HBL PSL"
                  />
                  <strong>{settings.name}</strong>
                  <Badge>{auctionStatus}</Badge>
                </div>
                <small>{stamp(settings.scheduledStartTime)} · PKR</small>
              </div>
              <a href="#room" className="ad-btn ad-go">
                <Gavel />
                {locked ? "Join the auction" : "Open the lobby"} →
              </a>
            </section>
          )}
          {pending > 0 && tab !== "trades" && (
            <a href="#trades" className="ad-note ad-line">
              {pending} trade awaiting your response · Review trade →
            </a>
          )}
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
              <Room />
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
  const { players, savePlayingXI } = useAuction();
  const pool = roster(players, team);
  const [ids, setIds] = useState(team.playingXI || []),
    [captain, c] = useState(team.captainId),
    [vice, v] = useState(team.viceCaptainId);
  const [message, note] = useState("");
  const chosen = ids.flatMap((id) => pool.filter((p) => p.id === id));
  const swap = (i: number, j: number) => {
    const copy = ids.slice();
    [copy[i], copy[j]] = [copy[j], copy[i]];
    setIds(copy);
  };
  return (
    <>
      <PanelTitle title="Playing XI" count={chosen.length + "/11"}>
        <DownloadMenu
          team={{ ...team, captainId: captain, viceCaptainId: vice }}
          pool={chosen}
          section="Playing XI"
        />
      </PanelTitle>
      <div className="ad-duo">
        <section className="ad-themed ad-sign" style={colors(team)}>
          <div className="ad-line">
            <Crest team={team} />
            <h3>{team.name}</h3>
          </div>
          {Array.from({ length: 11 }, (_, i) => {
            const p = chosen[i];
            return (
              <div className="ad-row ad-wrap" key={i}>
                {i + 1}{" "}
                {p ? (
                  <>
                    <Photo p={p} />
                    <strong className="ad-grow">{p.name}</strong>
                    <button
                      aria-pressed={captain === p.id}
                      onClick={() => {
                        c(p.id);
                        if (vice === p.id) v(undefined);
                      }}
                    >
                      C
                    </button>
                    <button
                      aria-pressed={vice === p.id}
                      onClick={() => {
                        v(p.id);
                        if (captain === p.id) c(undefined);
                      }}
                    >
                      VC
                    </button>
                    <button disabled={!i} onClick={() => swap(i, i - 1)}>
                      ↑
                    </button>
                    <button
                      disabled={i === chosen.length - 1}
                      onClick={() => swap(i, i + 1)}
                    >
                      ↓
                    </button>
                    <button
                      aria-label={"Remove " + p.name}
                      onClick={() => {
                        setIds(ids.filter((x) => x !== p.id));
                        if (captain === p.id) c(undefined);
                        if (vice === p.id) v(undefined);
                      }}
                    >
                      ×
                    </button>
                  </>
                ) : (
                  <small>Empty spot</small>
                )}
              </div>
            );
          })}
        </section>
        <section>
          <h3>Bench</h3>
          {!pool.length && <p>No players in your squad yet.</p>}
          {pool
            .filter((p) => !ids.includes(p.id))
            .map((p) => (
              <div key={p.id} className="ad-line ad-row">
                <Photo p={p} />
                <strong className="ad-grow">{p.name}</strong>
                <button
                  className="ad-btn"
                  disabled={ids.length >= 11}
                  onClick={() => setIds([...ids, p.id])}
                >
                  + Add
                </button>
              </div>
            ))}
        </section>
      </div>
      <div className="ad-wrap">
        <button
          className="ad-btn"
          onClick={() => {
            setIds([]);
            c(undefined);
            v(undefined);
          }}
        >
          Reset
        </button>
        <button
          className="ad-btn ad-go"
          disabled={chosen.length !== 11}
          onClick={() => {
            const result = validatePlayingXI(chosen);
            if (!result.valid) return note(result.errors.join(" "));
            savePlayingXI(team.id, ids, captain, vice);
            note("Playing XI submitted.");
          }}
        >
          Save XI
        </button>
        {message}
      </div>
    </>
  );
}

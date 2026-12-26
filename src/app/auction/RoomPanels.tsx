import { clipCountFor, hasClip } from "@/lib/anthem";
import { useEffect, useState } from "react";
import { ArrowRightLeft, Check, Gavel, Trophy } from "lucide-react";
import { useAuction } from "@/context/AuctionContext";
import type { Franchise } from "@/types/auction";
import {
  code,
  colors,
  cost,
  leagueMoney,
  limits,
  roles,
  roster,
  teamName,
} from "../admin/model";
import { Crest, Photo } from "../admin/ui";

export function CountdownLabel({ from }: { from?: number }) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const handle = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(handle);
  }, []);
  return (
    <span>
      {from
        ? "Opened " + Math.max(0, Math.floor((now - from) / 1000)) + "s ago"
        : new Date(now).toLocaleTimeString("en-GB")}
    </span>
  );
}
export function SquadStats({
  team,
  detail = false,
}: {
  team: Franchise;
  detail?: boolean;
}) {
  const { settings, players } = useAuction();
  const pool = roster(players, team),
    money = leagueMoney(settings);
  return (
    <div className="hd-squad-stats">
      <span>
        Squad
        <b>
          {pool.length}
          <small>/{settings.maxSquadSize}</small>
        </b>
      </span>
      {detail && (
        <>
          <span>
            Spent<b>{money(pool.reduce((n, p) => n + cost(p), 0))}</b>
          </span>
          <span>
            Balance<b>{money(team.remainingPurse)}</b>
          </span>
        </>
      )}
      <span>
        Overseas
        <b>
          {pool.filter((p) => p.isOverseas).length}
          <small>/{limits(settings).max}</small>
        </b>
      </span>
      <span>
        Uncapped
        <b>
          {pool.filter((p) => p.isUncapped).length}
          <small>/{settings.minUncappedU23Squad}</small>
        </b>
      </span>
    </div>
  );
}
export function SquadSheet({
  team,
  clubs,
  select,
}: {
  team: Franchise;
  clubs: Franchise[];
  select: (f: Franchise) => void;
}) {
  const { settings, players } = useAuction();
  const money = leagueMoney(settings),
    pool = roster(players, team);
  const index = clubs.findIndex((f) => f.id === team.id);
  const step = (by: number) =>
    select(clubs[(index + by + clubs.length) % clubs.length]);
  return (
    <>
      <div className="ad-line">
        <button
          aria-label="Previous team"
          className="ad-btn"
          onClick={() => step(-1)}
        >
          ‹
        </button>
        <div className="hd-partners ad-grow">
          {clubs.map((f) => (
            <button
              key={f.id}
              aria-pressed={f.id === team.id}
              style={colors(f)}
              onClick={() => select(f)}
            >
              <Crest team={f} />
              {code(f)}
            </button>
          ))}
        </div>
        <button
          aria-label="Next team"
          className="ad-btn"
          onClick={() => step(1)}
        >
          ›
        </button>
      </div>
      <div className="ad-themed ad-inset ad-wrap" style={colors(team)}>
        <Crest team={team} />
        <SquadStats team={team} detail />
      </div>
      {pool.map((p, i) => (
        <div className="ad-row ad-line" key={p.id}>
          <b className="hd-rank">{i + 1}</b>
          <Photo p={p} />
          <strong className="ad-grow">
            {p.name} {p.isOverseas ? "✈" : ""}
            <small>
              {roles[p.primaryRole]} {p.primaryRole}
            </small>
          </strong>
          <b>{p.additionalSigning ? "Additional signing" : money(cost(p))}</b>
        </div>
      ))}
      <div className="ad-wrap">
        <span className="ad-grow">
          {pool.length} signed ·{" "}
          {Math.max(0, settings.minSquadSize - pool.length)} needed
        </span>
        <strong>Total {money(pool.reduce((n, p) => n + cost(p), 0))}</strong>
      </div>
    </>
  );
}

export function RoomSettings({ close }: { close: () => void }) {
  const { settings, updateSettings, franchises } = useAuction();
  const clipCount = franchises.filter(f => hasClip(f.id)).length;
  const trackCount = franchises.reduce((total, f) => total + clipCountFor(f.id), 0);
  const [auto, setAuto] = useState(settings.autoCloseBidding !== false);
  const [advance, setAdvance] = useState(settings.autoOpenNext !== false);
  const [allOut, setAllOut] = useState(!!settings.autoSellOnAllOut);
  const [music, setMusic] = useState(settings.playTeamAnthem !== false);
  const [postTrades, setPostTrades] = useState(!!settings.allowTradesAfterAuction);
  const [delay, setDelay] = useState(settings.openingDelaySeconds ?? 5);
  const [seconds, change] = useState(settings.defaultTimerSeconds || 30);
  const toggle = (label:string,enabled: boolean, set: (value: boolean) => void, yesNo = false) => (
    <button
      type="button"
      className="ad-btn"
      role="switch"
      aria-label={label}
      aria-checked={enabled}
      onClick={() => set(!enabled)}
    >
      {yesNo ? (enabled ? "Yes" : "No") : (enabled ? "On" : "Off")}
    </button>
  );
  return (
    <>
      <section className="ad-inset ad-wrap hd-auto">
        <Gavel />
        <div className="ad-grow">
          <strong>Automatic sold / unsold</strong>
          <small>
            When time expires, award the player to the top bidder or mark them
            unsold.
          </small>
        </div>
        {toggle("Automatic sold / unsold",auto, setAuto)}
      </section>
      {auto && (
        <label className="ad-line">
          <input
            type="checkbox"
            checked={allOut}
            onChange={(e) => setAllOut(e.target.checked)}
          />{" "}
          Close early if every other bidder is out
        </label>
      )}
      <label className="ad-field">
        Bidding time in seconds
        <input
          type="number"
          min={5}
          max={180}
          value={seconds}
          onChange={(e) => change(+e.target.value)}
        />
      </label>
      <section className="ad-inset ad-wrap hd-auto">
        <Gavel />
        <div className="ad-grow">
          <strong>Auto-open next player</strong>
          <small>{advance?"Continue the selected group after each result.":"Hold the remaining queue until you open the next player."}</small>
        </div>
        {toggle("Auto-open next player",advance, setAdvance)}
      </section>
      <section className="ad-inset ad-wrap">
        <div className="ad-grow">
          <strong>Interval between players</strong>
          <small>Wait before opening the next lot.</small>
        </div>
        <div className="ad-tabs">
          {[2, 5, 10, 15].map((n) => (
            <button
              key={n}
              aria-pressed={n === delay}
              onClick={() => setDelay(n)}
            >
              {n} s
            </button>
          ))}
        </div>
      </section>
      <section className="ad-inset ad-wrap hd-auto">
        <Trophy />
        <div className="ad-grow">
          <strong>Team anthem</strong>
          <small>{clipCount ? `${trackCount} clips across ${clipCount} of ${franchises.length} teams. Each sale plays 5.5 s of the winning team's music and keeps the card visible for at least 6 s.` : "No team clips installed. Sales will use the usual auction sounds."}</small>
        </div>
        {toggle("Team anthem",music, setMusic)}
      </section>
      <section className="ad-inset ad-wrap hd-auto">
        <ArrowRightLeft />
        <div className="ad-grow">
          <strong>Post-auction trades</strong>
          <small>
            {postTrades
              ? "Teams can trade players after the auction finishes."
              : "Post-auction trades are disabled."}
          </small>
        </div>
        {toggle("Post-auction trades", postTrades, setPostTrades, true)}
      </section>
      <div className="ad-actions">
        <button className="ad-btn" onClick={close}>
          Cancel
        </button>
        <button
          className="ad-btn ad-go"
          disabled={!Number.isInteger(seconds) || seconds < 5 || seconds > 180}
          onClick={() => {
            updateSettings({
              defaultTimerSeconds: seconds,
              openingDelaySeconds: delay,
              autoOpenNext: advance,
              autoCloseBidding: auto,
              autoSellOnAllOut: allOut,
              playTeamAnthem: music,
              allowTradesAfterAuction: postTrades,
            });
            close();
          }}
        >
          <Check />
          Save
        </button>
      </div>
    </>
  );
}

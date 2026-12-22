import { Fragment, useState } from "react";
import {
  ArrowRightLeft,
  Download,
  LockKeyhole,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type { Franchise, Player, TradeOffer } from "@/types/auction";
import { useAuction } from "@/context/AuctionContext";
import { fetchRemoteAuctionState } from "@/lib/supabase";
import {
  acquired,
  code,
  colors,
  cost,
  limits,
  money,
  roles,
  roster,
  signed,
  teamName,
  teams as displayTeams,
  useDesk,
  type Popup,
  type Tab,
} from "./model";
import {
  Actions,
  Amount,
  Badge,
  Crest,
  ModalBox,
  PanelTitle,
  Photo,
} from "./ui";

export function DownloadMenu({
  team,
  pool,
  section,
}: {
  team: Franchise;
  pool: Player[];
  section: string;
}) {
  const { room, notice } = useDesk();
  const [busy, setBusy] = useState(false);
  const download = async (format: string) => {
    setBusy(true);
    try {
      const { downloadTeam } = await import("./downloads");
      await downloadTeam(format, section, room.settings, team, pool);
    } catch {
      notice("Could not export this sheet. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="ad-download">
      <summary className="ad-btn">
        <Download />
        {busy
          ? "Preparing…"
          : section === "Squad"
            ? "Download squad"
            : "Download"}
      </summary>
      <div className="ad-menu">
        {["Picture", "Excel", "CSV"].map((f) => (
          <button
            key={f}
            disabled={busy}
            onClick={(e) => {
              e.currentTarget.closest("details")!.open = false;
              download(f);
            }}
          >
            {f}
          </button>
        ))}
      </div>
    </details>
  );
}

function Quota({
  value,
  max,
  icon,
}: {
  value: number;
  max: number;
  icon: string;
}) {
  return (
    <span className="hd-quota" data-type={icon}>
      {icon} {value}/{max}
      <span aria-hidden="true">
        {Array.from({ length: Math.min(max, 20) }, (_, i) => (
          <i data-full={i < value} key={i} />
        ))}
      </span>
    </span>
  );
}
function Signings() {
  const {
    room: { settings: s, franchises, players },
    locked,
    show,
    changeTab,
  } = useDesk();
  const l = limits(s);
  const { role, authenticatedFranchiseId: mine } = useAuction();
  const editable = role === "team_owner" && !locked && !s.signingsLocked;
  const picks = players.filter(signed);
  const retained = picks.filter((p) => p.status === "retained").length;
  return (
    <>
      <PanelTitle title="Pre-auction signings" count={picks.length}>
        {role === "admin" ? (
          <button
            className="ad-btn"
            disabled={locked}
            onClick={() => show("lock")}
          >
            <LockKeyhole />
            {s.signingsLocked ? "Unlock signings" : "Lock signings"}
          </button>
        ) : (
          <Badge>{editable ? "Open for owners" : "Read only"}</Badge>
        )}
      </PanelTitle>
      <div className="ad-wrap hd-quotas">
        <Badge>
          🔒 {retained} retained · up to {l.retained} per team
        </Badge>
        <Badge>
          ✍ {picks.length - retained} direct signings · up to {l.direct} per
          team
        </Badge>
        <Badge>
          {l.total} per team before the auction · retained and direct together
        </Badge>
      </div>
      {!players.length && (
        <div className="ad-empty ad-line">
          Add players first. Signings are chosen from them.
          <button className="ad-btn" onClick={() => changeTab("Players")}>
            Open Players →
          </button>
        </div>
      )}
      {franchises
        .slice()
        .sort(
          (a, b) =>
            (a.id === mine
              ? -1
              : displayTeams.findIndex((x) => x.id === a.id)) -
            (b.id === mine ? -1 : displayTeams.findIndex((x) => x.id === b.id)),
        )
        .map((t) => {
          const pool = roster(picks, t);
          const n = pool.filter((p) => p.status === "retained").length;
          return (
            <section
              className="ad-sign ad-themed hd-signing"
              style={colors(t)}
              key={t.id}
            >
              <div className="ad-wrap">
                <Crest team={t} />
                <strong>{teamName(t)}</strong>
                <Badge>{code(t)}</Badge>
                <DownloadMenu
                  team={t}
                  pool={pool}
                  section="Pre-auction signings"
                />
                <span className="ad-grow" />
                <div className="ad-wrap hd-quota-list">
                  <Quota
                    icon="🔒"
                    value={n}
                    max={Math.min(l.retained, l.total - pool.length + n)}
                  />
                  <Quota
                    icon="✍"
                    value={pool.length - n}
                    max={Math.min(l.direct, l.total - n)}
                  />
                  <Badge>
                    {pool.length}/{l.total}
                  </Badge>
                </div>
                <div className="ad-balance">
                  <div className="ad-line">
                    <small>BUDGET LEFT</small>
                    <b>{money(t.remainingPurse)}</b>
                  </div>
                  <progress
                    aria-label="Budget spent"
                    value={Math.max(0, t.initialPurse - t.remainingPurse)}
                    max={t.initialPurse}
                  />
                  <small>
                    {Math.max(0, s.minSquadSize - t.squadCount)} places to fill
                  </small>
                </div>
              </div>
              <div className="ad-wrap">
                {!pool.length && (!editable || t.id !== mine) && (
                  <small className="hd-no-picks">No signings yet.</small>
                )}
                {pool.map((p) => (
                  <button
                    key={p.id}
                    className="ad-pick ad-line"
                    disabled={!editable || t.id !== mine || p.tradedIn}
                    onClick={() => show("sign", { team: t, player: p })}
                  >
                    <Photo p={p} />
                    <span>
                      {p.name}
                      <small>
                        <em>{acquired(p) === "DS" ? "Direct" : acquired(p)}</em>{" "}
                        <b>{p.additionalSigning ? "DS" : money(cost(p))}</b>
                      </small>
                    </span>
                  </button>
                ))}
                {editable && t.id === mine && (
                  <button
                    className="ad-pick"
                    onClick={() => show("sign", { team: t })}
                    disabled={
                      locked ||
                      pool.length >= l.total ||
                      !players.some((p) => p.status === "upcoming")
                    }
                  >
                    <Plus />
                    Add signing
                  </button>
                )}
              </div>
            </section>
          );
        })}
    </>
  );
}

function Squads() {
  const {
    room: { settings: s, franchises, players },
  } = useDesk();
  const { activeFranchise } = useAuction();
  const [id, select] = useState(activeFranchise?.id || franchises[0].id);
  const t = franchises.find((f) => f.id === id) || franchises[0];
  const pool = roster(players, t);
  const fill = Math.max(0, s.minSquadSize - pool.length);
  const l = limits(s);
  const spend = (list: Player[]) =>
    money(list.reduce((sum, p) => sum + cost(p), 0));
  const stats = [
    [money(t.remainingPurse), "Purse left"],
    [spend(pool.filter((p) => !signed(p))), "Spent at auction"],
    [spend(pool.filter(signed)), "Signed before"],
    [pool.length + "/" + s.maxSquadSize, "Squad"],
    [fill, "Still to fill"],
    [pool.filter((p) => p.isOverseas).length + "/" + l.max, "Overseas"],
    [
      money(
        pool.length === s.maxSquadSize
          ? 0
          : Math.max(
              0,
              t.remainingPurse - Math.max(0, fill - 1) * l.tiers[0].price,
            ),
      ),
      "Most it can bid",
    ],
  ];
  return (
    <>
      <PanelTitle
        title={activeFranchise ? "My squad" : "Squads"}
        count={activeFranchise ? pool.length : franchises.length}
      />
      {!activeFranchise && (
        <div className="ad-picker">
          {franchises.map((f) => (
            <button
              key={f.id}
              aria-pressed={f.id === t.id}
              style={colors(f)}
              onClick={() => select(f.id)}
            >
              <img alt={teamName(f)} src={f.logo} />
              {code(f)}
              <b>{roster(players, f).length}</b>
            </button>
          ))}
        </div>
      )}
      <div key={t.id} className="ad-panel" style={colors(t)}>
        <div className="ad-line ad-themed ad-squad">
          <Crest team={t} />
          <div className="ad-grow">
            <h3>{teamName(t)}</h3>
            <small>{t.isClaimed ? t.ownerName : "No owner yet"}</small>
          </div>
          <DownloadMenu team={t} pool={pool} section="Squad" />
        </div>
        <div className="ad-stats">
          {stats.map(([n, label]) => (
            <div key={label} className="ad-themed">
              <b>{n}</b>
              <small>{label}</small>
            </div>
          ))}
        </div>
        {!pool.length ? (
          <div className="ad-empty">
            <span>🏏</span>No players yet.
          </div>
        ) : (
          pool.map((p) => (
            <div className="ad-row ad-line" key={p.id}>
              <Photo p={p} />
              <div className="ad-grow">
                {p.name}
                <small>
                  {roles[p.primaryRole]} {p.primaryRole} · {p.nationality}
                </small>
              </div>
              <Badge>{acquired(p)}</Badge>
              {money(cost(p))}
            </div>
          ))
        )}
      </div>
    </>
  );
}
function Elevens() {
  const {
    room: { franchises, players, settings },
    active,
    notice,
  } = useDesk();
  const [snapshot, setSnapshot] = useState<{
    source: Franchise[];
    teams: Franchise[];
  } | null>(null);
  const displayed =
    snapshot?.source === franchises ? snapshot.teams : franchises;
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    if (!active) {
      notice("Owners pick their XI in the shared room.");
      return;
    }
    setBusy(true);
    const latest = await fetchRemoteAuctionState();
    setBusy(false);
    if (
      !latest ||
      (latest.settings as { id: string })?.id !== settings.id ||
      !Array.isArray(latest.franchises)
    )
      return notice("Could not refresh the current room.");
    setSnapshot({
      source: franchises,
      teams: latest.franchises as Franchise[],
    });
    notice("Playing XIs refreshed.");
  };
  return (
    <>
      <PanelTitle
        title="Playing XIs"
        count={displayed.filter((t) => t.playingXI?.length === 11).length}
      >
        <button className="ad-btn" onClick={refresh} disabled={busy}>
          <RefreshCw />
          Refresh
        </button>
      </PanelTitle>
      <div className="ad-xis">
        {displayed.map((t) => {
          const pool = (t.playingXI || [])
            .map((id) =>
              players.find((p) => p.id === id && p.soldToFranchiseId === t.id),
            )
            .filter((p): p is Player => !!p);
          return (
            <section className="ad-themed ad-xi" style={colors(t)} key={t.id}>
              <div className="ad-line">
                <Crest team={t} />
                <div className="ad-grow">
                  <h3>{teamName(t)}</h3>
                  <small>
                    {pool.length ? pool.length + " / 11" : "NO XI YET"}
                  </small>
                </div>
                {!!pool.length && (
                  <DownloadMenu team={t} pool={pool} section="Playing XI" />
                )}
              </div>
              {!pool.length ? (
                <p>
                  <span>🏏</span>The owner hasn’t picked an XI.
                </p>
              ) : (
                pool.map((p, i) => (
                  <div className="ad-line ad-row" key={p.id}>
                    {i + 1}
                    <Photo p={p} />
                    {p.name}
                    {p.id === t.captainId
                      ? " (C)"
                      : p.id === t.viceCaptainId
                        ? " (VC)"
                        : ""}
                  </div>
                ))
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
export function Rosters({ tab }: { tab: Tab }) {
  return tab === "Squads" ? (
    <Squads />
  ) : tab === "Playing XIs" ? (
    <Elevens />
  ) : (
    <Signings />
  );
}
function useCommand() {
  const { ownerAction } = useAuction();
  const { notice, close } = useDesk();
  const [busy, wait] = useState(false);
  const run = async (command: Record<string, unknown>) => {
    if (busy) return;
    wait(true);
    try {
      const err = await ownerAction(command);
      if (err) notice(err);
      else {
        close();
        notice("Changes saved.");
      }
    } finally {
      wait(false);
    }
  };
  return { run, busy };
}

export function Trades() {
  const {
    room: { players, tradeOffers, settings, franchises },
    show,
    locked,
    save,
  } = useDesk();
  const { role, activeFranchise: mine, auctionStatus } = useAuction();
  const { run, busy } = useCommand();
  const [all, setAll] = useState(false);
  const open = settings.allowTradesBeforeAuction !== false;
  const allowed = role === "team_owner" && mine && open && !locked && !busy;
  const personal = tradeOffers.filter(
    (t) => mine && [t.fromFranchiseId, t.toFranchiseId].includes(mine.id),
  );
  const list = tradeOffers.filter(
    (t) =>
      all || !mine || [t.fromFranchiseId, t.toFranchiseId].includes(mine.id),
  );
  return (
    <>
      <PanelTitle title="Trades" count={list.length}>
        {role === "admin" && (
          <button
            className="ad-btn"
            disabled={locked}
            onClick={() =>
              save({
                settings: { ...settings, allowTradesBeforeAuction: !open },
              })
            }
          >
            <LockKeyhole />
            {open ? "Lock trades" : "Unlock trades"}
          </button>
        )}
        {role === "team_owner" && mine && (
          <>
            <button
              className="ad-btn ad-go"
              disabled={!allowed}
              onClick={() => show("trade")}
            >
              <ArrowRightLeft />
              {open && !locked ? "Record a trade" : "Trades locked"}
            </button>
          </>
        )}
      </PanelTitle>
      {mine && (
        <div className="ad-tabs">
          <button aria-pressed={!all} onClick={() => setAll(false)}>
            My trades <b>{personal.length}</b>
          </button>
          <button aria-pressed={all} onClick={() => setAll(true)}>
            All trades <b>{tradeOffers.length}</b>
          </button>
        </div>
      )}
      {!list.length && (
        <div className="ad-empty hd-trade-empty">
          <ArrowRightLeft />
          <h3>No trades yet.</h3>
          <p>
            {!open ||
            (locked &&
              !["Ready", "Configuration", "Draft"].includes(auctionStatus))
              ? "Trades are locked."
              : mine
                ? "Agree a deal with another team and record it here."
                : "When two teams agree a deal, their trade will appear here."}
          </p>
        </div>
      )}
      {list.map((t) => {
        const a = franchises.find((f) => f.id === t.fromFranchiseId),
          b = franchises.find((f) => f.id === t.toFranchiseId);
        const give = players.find((p) => p.id === t.offeredPlayerId),
          take = players.find((p) => p.id === t.requestedPlayerId);
        const confirmed = ["accepted", "approved_by_admin"].includes(t.status);
        const summary =
          [give?.name, t.offeredCash ? money(t.offeredCash) : ""]
            .filter(Boolean)
            .join(" + ") +
          " ↔ " +
          [take?.name, t.requestedCash ? money(t.requestedCash) : ""]
            .filter(Boolean)
            .join(" + ");
        return (
          <section className="ad-sign ad-inset hd-trade" key={t.id}>
            <div className="ad-wrap">
              <strong>
                {a && <Crest team={a} />} {a && teamName(a)} <ArrowRightLeft />{" "}
                {b && <Crest team={b} />} {b && teamName(b)}
              </strong>
              <Badge>
                {confirmed
                  ? "Confirmed"
                  : t.status === "pending"
                    ? "Waiting for " + b?.name
                    : t.status}
              </Badge>
            </div>
            <div className="ad-wrap">
              <div className="hd-swap">
                <div className="ad-themed ad-line" style={a && colors(a)}>
                  {give && <Photo p={give} />}
                  <div>
                    <small>{a && teamName(a)} gives</small>
                    <strong>
                      {[give?.name, t.offeredCash ? money(t.offeredCash) : ""]
                        .filter(Boolean)
                        .join(" + ")}
                    </strong>
                  </div>
                </div>
                <ArrowRightLeft />
                <div className="ad-themed ad-line" style={b && colors(b)}>
                  {take && <Photo p={take} />}
                  <div>
                    <small>{b && teamName(b)} gives</small>
                    <strong>
                      {[
                        take?.name,
                        t.requestedCash ? money(t.requestedCash) : "",
                      ]
                        .filter(Boolean)
                        .join(" + ")}
                    </strong>
                  </div>
                </div>
              </div>
              <span className="ad-grow" />
              {confirmed && a && b && (give || take) && (
                <button
                  className="ad-btn"
                  onClick={async () => {
                    const { downloadTrade } = await import("./downloads");
                    await downloadTrade(a, b, t, give, take);
                  }}
                >
                  Download picture
                </button>
              )}
              {allowed &&
                t.status === "pending" &&
                (mine.id === t.toFranchiseId ? (
                  <>
                    <button
                      className="ad-btn"
                      onClick={() => run({ op: "reject", id: t.id })}
                    >
                      Decline
                    </button>
                    <button
                      className="ad-btn ad-go"
                      onClick={() => {
                        if (window.confirm("Confirm trade? " + summary))
                          run({ op: "accept", id: t.id });
                      }}
                    >
                      Confirm trade
                    </button>
                  </>
                ) : (
                  mine.id === t.fromFranchiseId && (
                    <>
                      <button
                        className="ad-btn"
                        onClick={() => show("trade", { trade: t })}
                      >
                        Change trade
                      </button>
                      <button
                        className="ad-btn"
                        onClick={() => run({ op: "cancel", id: t.id })}
                      >
                        Withdraw offer
                      </button>
                    </>
                  )
                ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

function TradeForm({ team, trade }: { team: Franchise; trade?: TradeOffer }) {
  const {
    room: { franchises, players, settings },
  } = useDesk();
  const { run, busy } = useCommand();
  const [partner, choose] = useState(trade?.toFranchiseId || "");
  const [mode, switchMode] = useState(
    !trade
      ? 0
      : !trade.offeredPlayerId || !trade.requestedPlayerId
        ? 1
        : trade.offeredCash || trade.requestedCash
          ? 2
          : 0,
  );
  const [give, offer] = useState(trade?.offeredPlayerId || "");
  const [take, request] = useState(trade?.requestedPlayerId || "");
  const [cash, amount] = useState(
    trade?.offeredCash || trade?.requestedCash || 0,
  );
  const [reverse, payFromPartner] = useState(!!trade?.requestedCash);
  const other = franchises.find((f) => f.id === partner);
  const mineGives = mode !== 1 || reverse;
  const partnerGives = mode !== 1 || !reverse;
  const myPlayer = players.find(
    (p) => p.id === give && p.soldToFranchiseId === team.id,
  );
  const theirPlayer = players.find(
    (p) => p.id === take && p.soldToFranchiseId === partner,
  );
  const delta =
    (mineGives && myPlayer ? cost(myPlayer) : 0) -
    (partnerGives && theirPlayer ? cost(theirPlayer) : 0) +
    (mode ? (reverse ? cash : -cash) : 0);
  const nextPurse = (side: Franchise, out?: Player, inc?: Player) => {
    const paid = (p: Player) =>
      p.status === "direct_signing" && !p.additionalSigning;
    const pool = roster(players, side);
    const before = pool.some(paid);
    const after =
      pool.some((p) => p !== out && paid(p)) || (!!inc && paid(inc));
    return (
      side.remainingPurse +
      (side === team ? delta : -delta) +
      (Number(after) - Number(before)) * limits(settings).bonus
    );
  };
  const left = nextPurse(
    team,
    mineGives ? myPlayer : undefined,
    partnerGives ? theirPlayer : undefined,
  );
  const right = other
    ? nextPurse(
        other,
        partnerGives ? theirPlayer : undefined,
        mineGives ? myPlayer : undefined,
      )
    : 0;
  const pick = (id: string, value: string, set: (id: string) => void) => (
    <select
      aria-label={"Player for " + id}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      <option value="">Add player for {id.toUpperCase()}</option>
      {players
        .filter((p) => p.soldToFranchiseId === id)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} · {money(cost(p))}
          </option>
        ))}
    </select>
  );
  return (
    <ModalBox wide title={trade ? "Change trade" : "Record a trade"}>
      <div className="ad-wrap hd-trade-partners">
        <Crest team={team} />
        {teamName(team)}
        <ArrowRightLeft />
        {other ? (
          <>
            <Crest team={other} />
            {teamName(other)}
          </>
        ) : (
          "Choose a partner"
        )}
      </div>
      <strong>Partner franchise</strong>
      <div className="ad-picker">
        {franchises
          .filter((f) => f.id !== team.id)
          .map((f) => (
            <button
              key={f.id}
              style={colors(f)}
              aria-pressed={partner === f.id}
              onClick={() => {
                choose(f.id);
                request("");
              }}
            >
              <Crest team={f} />
              {code(f)}
            </button>
          ))}
      </div>
      {other && (
        <small className="ad-inset">
          {teamName(other)} must confirm this trade. Until then it stays pending
          and the players are held.
        </small>
      )}
      <strong>What kind of trade?</strong>
      <div className="ad-tabs hd-trade-types">
        {["Player for player", "Player for cash", "Player + cash"].map(
          (text, i) => (
            <button
              key={i}
              aria-pressed={i === mode}
              onClick={() => switchMode(i)}
            >
              {text}
            </button>
          ),
        )}
      </div>
      {other && (
        <>
          {mode !== 0 && (
            <>
              <strong>Who pays the cash?</strong>
              <div className="ad-tabs">
                <button
                  aria-pressed={!reverse}
                  onClick={() => payFromPartner(false)}
                >
                  {teamName(team)} pays
                </button>
                <button
                  aria-pressed={reverse}
                  onClick={() => payFromPartner(true)}
                >
                  {teamName(other)} pays
                </button>
              </div>
            </>
          )}
          <div className="hd-swap">
            {[team, other].map((side, i) => (
              <Fragment key={side.id}>
                {i === 1 && <ArrowRightLeft />}
                <div className="ad-themed ad-field" style={colors(side)}>
                  <strong className="ad-line">
                    <Crest team={side} />
                    {teamName(side)} gives
                  </strong>
                  {(i === 0 ? mineGives : partnerGives) ? (
                    i === 0 ? (
                      pick(side.id, give, offer)
                    ) : (
                      pick(side.id, take, request)
                    )
                  ) : (
                    <span>Cash only</span>
                  )}
                </div>
              </Fragment>
            ))}
          </div>
          {mode !== 0 && (
            <Amount
              label={"Amount paid by " + teamName(reverse ? other : team)}
              value={cash}
              set={amount}
            />
          )}
          <strong>What changes</strong>
          <div className="ad-duo">
            {[team, other].map((side, i) => (
              <div className="ad-inset" key={side.id} style={colors(side)}>
                <strong>{teamName(side)}</strong>
                <small>
                  Budget left · {money(side.remainingPurse)} →{" "}
                  {money(i ? right : left)}
                </small>
                <small>
                  Squad · {side.squadCount} →{" "}
                  {side.squadCount +
                    (Number(partnerGives) - Number(mineGives)) * (i ? -1 : 1)}
                </small>
              </div>
            ))}
          </div>
          {(left < 0 || right < 0) && (
            <p role="alert">This deal exceeds the available budget.</p>
          )}
        </>
      )}
      <Actions
        disabled={
          busy ||
          !other ||
          (partnerGives && !theirPlayer) ||
          (mineGives && !myPlayer) ||
          (mode !== 0 && cash <= 0) ||
          left < 0 ||
          right < 0
        }
        label="Send trade offer"
        onSave={() =>
          run({
            op: "offer",
            replace: trade?.id,
            team: partner,
            give: mineGives ? give : "",
            take: partnerGives ? take : "",
            cash: mode && !reverse ? cash : 0,
            requestedCash: mode && reverse ? cash : 0,
          })
        }
      />
    </ModalBox>
  );
}

function SignForm({ team, player }: { team: Franchise; player?: Player }) {
  const {
    room: { players, settings },
    save,
    changeTab,
  } = useDesk();
  const l = limits(settings);
  const [id, select] = useState(player?.id || "");
  const [price, setPrice] = useState(player?.soldPrice || 0);
  const [kind, setKind] = useState(
    player?.additionalSigning ? 2 : player?.status === "direct_signing" ? 1 : 0,
  );
  const [query, search] = useState("");
  const [remove, confirm] = useState(false);
  const { run, busy } = useCommand();
  const apply = (undo = false) =>
    run({
      op: undo ? "remove" : "sign",
      player: id,
      price,
      kind: ["retained", "direct", "extra"][kind],
    });
  return (
    <ModalBox title={player ? "Edit signing" : "Add signing"}>
      <div className="ad-line ad-inset" style={colors(team)}>
        <Crest team={team} />
        <h3>{teamName(team)}</h3>
      </div>
      {!player && (
        <input
          type="search"
          placeholder="Search players"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <select
        aria-label="Player"
        disabled={!!player}
        value={id}
        onChange={(e) => {
          select(e.target.value);
          setPrice(
            players.find((p) => p.id === e.target.value)?.basePrice || 0,
          );
        }}
      >
        <option value="">Choose a player</option>
        {players
          .filter(
            (p) =>
              p.id === id ||
              (p.status === "upcoming" &&
                p.name.toLowerCase().includes(query.toLowerCase())),
          )
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.nationality}
            </option>
          ))}
      </select>
      <strong>How did the player join?</strong>
      {[
        "Retained",
        "Purse-paid direct signing",
        "Additional direct signing",
      ].map((name, i) => (
        <label key={name} className="ad-inset ad-line">
          <input
            type="radio"
            name="sign-type"
            checked={kind === i}
            onChange={() => setKind(i)}
          />
          {name}
          <Badge>{[l.retained, l.direct - l.extra, l.extra][i]} per team</Badge>
        </label>
      ))}
      {!player && settings.allowTradesBeforeAuction !== false && (
        <button className="ad-btn" onClick={() => changeTab("Trades")}>
          Trade with another team →
        </button>
      )}
      {kind < 2 && (
        <Amount key={id} label="Signing price" value={price} set={setPrice} />
      )}
      <Actions
        label={player ? "Save changes" : "Add signing"}
        onSave={() => apply()}
        disabled={busy || !id || (kind < 2 && price <= 0)}
      >
        {player && (
          <button
            className="ad-btn ad-danger"
            onClick={() => (remove ? apply(true) : confirm(true))}
          >
            <Trash2 />
            {remove ? "Confirm removal" : "Remove"}
          </button>
        )}
      </Actions>
    </ModalBox>
  );
}
export function RosterDialog({ popup }: { popup: Popup }) {
  const { activeFranchise: team, role } = useAuction();
  const { locked, room } = useDesk();
  if (role !== "team_owner" || !team || locked) return null;
  if (
    popup.kind === "trade" &&
    room.settings.allowTradesBeforeAuction !== false
  )
    return <TradeForm trade={popup.trade} team={team} />;
  if (room.settings.signingsLocked || popup.team?.id !== team.id) return null;
  if (popup.kind === "sign" && popup.team)
    return <SignForm team={popup.team} player={popup.player} />;
  return null;
}

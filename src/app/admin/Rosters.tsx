import {
  DealCard,
  TradeSide,
  dealIds,
  heldPlayers,
  previewDeal,
  signingPrice,
  tradePool,
  tradePrice,
} from "./DealPlayers";
import { playerColors } from "@/components/PlayerIdentity";
import { useState } from "react";
import {
  ArrowRightLeft,
  Download,
  LockKeyhole,
  Plus,
  Trash2,
} from "lucide-react";
import type { Franchise, Player, TradeOffer } from "@/types/auction";
import { useAuction } from "@/context/AuctionContext";
import {
  leagueMoney,
  acquired,
  code,
  colors,
  cost,
  limits,
  money,
  roles,
  roleList,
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
  const money = leagueMoney(useDesk().room.settings);
  const {
    room: { settings: s, franchises, players },
    locked,
    show,
    changeTab,
  } = useDesk();
  const l = limits(s);
  const { role, authenticatedFranchiseId: mine } = useAuction();
  const editable = !locked && (role === "admin" || (role === "team_owner" && !s.signingsLocked));
  const canSign = (id:string) => editable && (role === "admin" || id === mine);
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
                {!pool.length && !canSign(t.id) && (
                  <small className="hd-no-picks">No signings yet.</small>
                )}
                {pool.map((p) => (
                  <button
                    key={p.id}
                    className="ad-pick ad-line hd-player-card hd-sweep"
                    style={playerColors(p)}
                    disabled={!canSign(t.id) || p.tradedIn}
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
                {canSign(t.id) && (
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
  const money = leagueMoney(useDesk().room.settings);
  const {
    room: { settings: s, franchises, players },
  } = useDesk();
  const { activeFranchise } = useAuction();
  const [id, select] = useState(activeFranchise?.id || franchises[0]?.id);
  const t = franchises.find((f) => f.id === id) || franchises[0];
  if(!t)return <p className="ad-empty">Choose teams to view squads.</p>;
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
        <section className="hd-plan" aria-label="Squad balance">
          {roleList.map(role=>{
            const count=pool.filter(p=>p.primaryRole===role).length;
            return <div key={role}><b>{roles[role]} {role}</b><small>{count} of {pool.length} signed</small>
              <progress aria-label={role} max={pool.length||1} value={count}/></div>;
          })}
          <div><b>Average budget</b><small>{fill?money(Math.floor(t.remainingPurse/fill))+" per required spot":"Minimum squad reached"}</small></div>
          <div><b>Reserve for next bid</b><small>{money(Math.max(0,fill-1)*l.tiers[0].price)} for other spots</small></div>
        </section>
        {!pool.length ? (
          <div className="ad-empty">
            <span>🏏</span>No players yet.
          </div>
        ) : (
          pool.map((p) => (
            <div
              className="ad-row ad-line hd-sweep hd-player-card"
              style={playerColors(p)}
              key={p.id}
            >
              <Photo p={p} />
              <div className="ad-grow">
                {p.name}
                <small>
                  {roles[p.primaryRole]} {p.primaryRole} · {p.nationality}
                  {p.isUncapped && !p.isOverseas && <span className="hp-uncapped">✦ Uncapped</span>}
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
  } = useDesk();
  const {role,auctionStatus}=useAuction();
  const displayed = franchises
    .filter(t => role !== "admin" || (active && auctionStatus==="Completed") || roster(players,t).length >= settings.minSquadSize);
  return (
    <>
      <PanelTitle
        title="Playing XIs"
        count={displayed.filter((t) => t.playingXI?.length === 11).length}
      />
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
                  <div
                    className="ad-line ad-row hd-player-card hd-sweep"
                    style={playerColors(p)}
                    key={p.id}
                  >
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
  const { ownerAction, role } = useAuction();
  const { notice, close, active, room, save } = useDesk();
  const [busy, wait] = useState(false);
  const run = async (command: Record<string, unknown>) => {
    if (busy) return;
    wait(true);
    try {
      if (role === "admin" && !active) {
        const { draftRosterChange } = await import("./draftRoster");
        await save(draftRosterChange(room, command));
        return;
      }
      const err = await ownerAction(command);
      if (err) notice(err);
      else {
        close();
        notice("Changes saved.");
      }
    } catch (error) {
      notice(error instanceof Error ? error.message : "Unable to save. Refresh and try again.");
    } finally {
      wait(false);
    }
  };
  return { run, busy };
}

export function Trades() {
  const money = leagueMoney(useDesk().room.settings);
  const {
    room: { players, tradeOffers, settings, franchises },
    show,
    active,
    locked,
    save,
  } = useDesk();
  const { role, activeFranchise: mine, auctionStatus } = useAuction();
  const { run, busy } = useCommand();
  const [view, setView] = useState("My trades");
  const post = active && auctionStatus === "Completed";
  const open = post ? settings.allowTradesAfterAuction === true : !locked && settings.allowTradesBeforeAuction !== false;
  const allowed = role === "team_owner" && mine && open && !busy;
  const personal = tradeOffers.filter(
    (t) => mine && [t.fromFranchiseId, t.toFranchiseId].includes(mine.id),
  );
  const incoming=personal.filter(t=>t.status==="pending" && t.toFranchiseId===mine?.id);
  const outgoing=personal.filter(t=>t.status==="pending" && t.fromFranchiseId===mine?.id);
  const groups:Record<string,TradeOffer[]>={"My trades":personal,Incoming:incoming,Outgoing:outgoing,"All trades":tradeOffers};
  const list=mine?groups[view]:tradeOffers;
  return (
    <>
      <PanelTitle title="Trades" count={list.length}>
        {open && <Badge>{post ? "Post-auction" : "Pre-auction"}</Badge>}
        {role === "admin" && !locked && (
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
        {(role === "admin" || (role === "team_owner" && mine)) && (
          <>
            <button
              className="ad-btn ad-go"
              disabled={!open || busy || franchises.length < 2}
              onClick={() => show("trade")}
            >
              <ArrowRightLeft />
              {open ? "Record a trade" : "Trades locked"}
            </button>
          </>
        )}
      </PanelTitle>
      {mine && (
        <div className="ad-tabs" role="group" aria-label="Trade inbox">
          {Object.entries(groups).map(([label,offers])=>
            <button key={label} aria-pressed={view===label} onClick={()=>setView(label)}>
              {label} <b>{offers.length}</b>
            </button>)}
        </div>
      )}
      {!list.length && (
        <div className="ad-empty hd-trade-empty">
          <ArrowRightLeft />
          <h3>{mine && (view==="Incoming" || view==="Outgoing")?"No pending "+view.toLowerCase()+" offers.":"No trades yet."}</h3>
          <p>
            {!open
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
        const give = players.filter((p) => dealIds(t).includes(p.id)),
          take = players.filter((p) => dealIds(t, false).includes(p.id));
        const confirmed = ["accepted", "approved_by_admin"].includes(t.status);
        const summary =
          [
            ...give.map((p) => p.name),
            t.offeredCash ? money(t.offeredCash) : "",
          ]
            .filter(Boolean)
            .join(" + ") +
          " ↔ " +
          [
            ...take.map((p) => p.name),
            t.requestedCash ? money(t.requestedCash) : "",
          ]
            .filter(Boolean)
            .join(" + ");
        return (
          <section className="ad-sign ad-inset hd-trade" key={t.id}>
            <div className="ad-wrap">
              <strong>
                {a && <Crest team={a} />} {a && teamName(a)} <ArrowRightLeft />{" "}
                {b && <Crest team={b} />} {b && teamName(b)}
              </strong>
              {t.createdAt>0 && <small>{new Date(t.createdAt).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</small>}
              <Badge>
                {confirmed
                  ? "Confirmed"
                  : t.status === "pending"
                    ? "Waiting for " + b?.name
                    : t.status}
              </Badge>
            </div>
            <div className="ad-wrap">
              <div className="hd-transfer-grid ad-grow">
                {[a, b].map(
                  (f, i) =>
                    f && (
                      <div key={f.id}>
                        <small>{teamName(f)} gives</small>
                        {(i ? take : give).map((p) => (
                          <DealCard
                            key={p.id}
                            p={p}
                            team={f}
                            price={tradePrice(p)}
                            label={
                              p.soldToFranchiseId
                                ? "Signing price"
                                : "Last season"
                            }
                          />
                        ))}
                        {Boolean(i ? t.requestedCash : t.offeredCash) && (
                          <b>{money((i ? t.requestedCash : t.offeredCash)!)}</b>
                        )}
                      </div>
                    ),
                )}
              </div>
              <span className="ad-grow" />
              {confirmed && a && b && (give.length || take.length) && (
                <button
                  className="ad-btn"
                  onClick={async () => {
                    const { downloadTrade } = await import("./downloads");
                    await downloadTrade(a, b, t, give, take, settings);
                  }}
                >
                  Download picture
                </button>
              )}
              {allowed && mine &&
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

function TradeForm({ team: initialTeam, trade }: { team: Franchise; trade?: TradeOffer }) {
  const money = leagueMoney(useDesk().room.settings);
  const {
    room: { franchises, players, settings },
  } = useDesk();
  const { run, busy } = useCommand();
  const { role, auctionStatus } = useAuction();
  const post = useDesk().active && auctionStatus === "Completed";
  const host = role === "admin";
  const [source, setSource] = useState(initialTeam.id);
  const team = franchises.find(f => f.id === source) ?? initialTeam;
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
  const [give, offer] = useState(dealIds(trade));
  const [take, request] = useState(dealIds(trade, false));
  const [cash, amount] = useState(
    trade?.offeredCash || trade?.requestedCash || 0,
  );
  const [reverse, payFromPartner] = useState(!!trade?.requestedCash);
  const other = franchises.find((f) => f.id === partner);
  const mineGives = mode !== 1 || reverse;
  const partnerGives = mode !== 1 || !reverse;
  const held = heldPlayers(useDesk().room.tradeOffers, trade?.id);
  const mine = tradePool(players, team, settings, held, post);
  const theirs = other ? tradePool(players, other, settings, held, post) : [];
  const selected = (pool: typeof mine, ids: string[]) =>
    pool.filter((c) => !c.reason && ids.includes(c.p.id)).map((c) => c.p);
  const outgoing = mineGives ? selected(mine, give) : [];
  const incoming = partnerGives ? selected(theirs, take) : [];
  const change = mode ? (reverse ? cash : -cash) : 0;
  const previews = other
    ? [
        previewDeal(players, team, outgoing, incoming, change, settings, post),
        previewDeal(players, other, incoming, outgoing, -change, settings, post),
      ]
    : [];
  const exceeds = previews.some((p) => p.invalid);
  return (
    <ModalBox wide title={trade ? "Change trade" : "Record a trade"}>
      <strong>Offering team</strong>
      <div className="hd-partners">
        {franchises.map((f) => (
          <button
            key={f.id}
            style={colors(f)}
            disabled={!host}
            onClick={() => { setSource(f.id); choose(""); offer([]); request([]); amount(0); }}
            aria-pressed={team.id === f.id}
          >
            <Crest team={f} />
            {code(f)}
          </button>
        ))}
      </div>
      <strong>{teamName(team)} · select partner</strong>
      <div className="hd-partners">
        {franchises
          .filter((f) => f.id !== team.id)
          .map((f) => (
            <button
              key={f.id}
              style={colors(f)}
              aria-pressed={partner === f.id}
              onClick={() => {
                choose(f.id);
                request([]);
              }}
            >
              <Crest team={f} />
              {code(f)}
            </button>
          ))}
      </div>
      {other && (
        <small className="ad-inset">
          {host ? "Recording the trade will immediately update both squads and purses."
            : teamName(other) + " must confirm this trade. The players are held until then."}
        </small>
      )}
      <strong>What kind of trade?</strong>
      <div className="hd-kinds hd-deals">
        {["Player for player", "Player for cash", "Player + cash"].map(
          (text, i) => (
            <button
              key={i}
              className="hd-choice"
              style={
                {
                  "--accent": ["#5cc7ff", "#44e4b4", "#5cdeed"][i],
                } as React.CSSProperties
              }
              aria-pressed={i === mode}
              onClick={() => switchMode(i)}
            >
              <span>{["🔄", "💰", "🔄 💰"][i]}</span>
              <strong>{text}</strong>
              <small>
                {
                  [
                    "Exchange players without a fee.",
                    "Pay the other team to sign its players.",
                    "Swap players and include a cash payment.",
                  ][i]
                }
              </small>
            </button>
          ),
        )}
      </div>
      {other && (
        <>
          {mode !== 0 && (
            <>
              <strong>
                {mode === 1
                  ? "Which side receives players?"
                  : "Which side pays the fee?"}
              </strong>
              <div className="ad-tabs">
                <button
                  aria-pressed={!reverse}
                  onClick={() => payFromPartner(false)}
                >
                  <Crest team={team} /> {teamName(team)} {mode === 2 && "pays"}
                </button>
                <button
                  aria-pressed={reverse}
                  onClick={() => payFromPartner(true)}
                >
                  <Crest team={other} /> {teamName(other)}{" "}
                  {mode === 2 && "pays"}
                </button>
              </div>
            </>
          )}
          <div className="hd-transfer-grid">
            {partnerGives && (
              <TradeSide
                key={partner}
                from={other}
                to={team}
                choices={theirs}
                picked={take}
                set={request}
              />
            )}
            {mineGives && (
              <TradeSide
                key={team.id}
                from={team}
                to={other}
                choices={mine}
                picked={give}
                set={offer}
              />
            )}
            {mode === 1 && (
              <div
                className="ad-inset ad-themed"
                style={colors(reverse ? team : other)}
              >
                <div className="ad-line">
                  <Crest team={reverse ? team : other} />
                  <strong>
                    {teamName(reverse ? team : other)} receives cash
                  </strong>
                </div>
                <Amount
                  label={teamName(reverse ? other : team) + " pays"}
                  value={cash}
                  set={amount}
                />
              </div>
            )}
          </div>
          {mode === 2 && (
            <Amount
              label={
                teamName(reverse ? other : team) +
                " pays " +
                teamName(reverse ? team : other)
              }
              value={cash}
              set={amount}
            />
          )}
          <strong>What changes</strong>
          <div className="hd-transfer-grid">
            {previews.map(({ team: side, left, used, next, invalid }) => (
              <div
                key={side.id}
                className="ad-inset ad-themed"
                style={colors(side)}
              >
                <div className="ad-line">
                  <Crest team={side} />
                  <strong>{teamName(side)}</strong>
                </div>
                <small>
                  Budget left · {money(side.remainingPurse)} → {money(left)}
                </small>
                <small>
                  Retentions · {used} → {next} of {limits(settings).retained}
                </small>
                {invalid && (
                  <p role="alert">
                    This trade exceeds the budget or squad limits.
                  </p>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      <Actions
        disabled={
          busy ||
          !other ||
          exceeds ||
          (partnerGives &&
            (!incoming.length || incoming.length !== take.length)) ||
          (mineGives &&
            (!outgoing.length || outgoing.length !== give.length)) ||
          (mode !== 0 && cash <= 0)
        }
        label={host ? "Record trade" : "Send trade offer"}
        onSave={() =>
          run({
            op: "offer",
            ...(host ? { actingTeam:team.id } : {}),
            replace: trade?.id,
            team: partner,
            giveIds: outgoing.map((p) => p.id),
            takeIds: incoming.map((p) => p.id),
            cash: mode && !reverse ? cash : 0,
            requestedCash: mode && reverse ? cash : 0,
          })
        }
      />
    </ModalBox>
  );
}

export function signingPool(
  players: Player[],
  teamId: string,
  retained: boolean,
) {
  return players.filter(
    (p) =>
      p.status === "upcoming" &&
      !p.soldToFranchiseId &&
      (!retained || p.previousFranchiseId === teamId),
  );
}

function SignForm({ team, player }: { team: Franchise; player?: Player }) {
  const money = leagueMoney(useDesk().room.settings);
  const {
    room: { players, settings, tradeOffers },
    show,
  } = useDesk();
  const [chosen, chooseType] = useState(!!player);
  const held = heldPlayers(tradeOffers);
  const l = limits(settings);
  const [id, select] = useState(player?.id || "");
  const [price, setPrice] = useState(player?.soldPrice || 0);
  const [kind, setKind] = useState(
    player?.additionalSigning ? 2 : player?.status === "direct_signing" ? 1 : 0,
  );
  const [query, search] = useState("");
  const [remove, confirm] = useState(false);
  const { run, busy } = useCommand();
  const [visible, showCount] = useState(36);
  const eligible = signingPool(players, team.id, kind === 0);
  const choices = eligible.filter((p) =>
    (p.name + " " + p.nationality)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const selected = player ?? eligible.find((p) => p.id === id);
  const group = (p: Player) =>
    p.additionalSigning ? 2 : p.status === "direct_signing" ? 1 : 0;
  const used = roster(players, team).filter((p) => p.id !== player?.id);
  const counts = [0, 1, 2].map(
    (i) => used.filter((p) => group(p) === i).length,
  );
  const slots = [l.retained, l.direct - l.extra, l.extra];
  const valid =
    chosen &&
    counts[kind] < slots[kind] &&
    used.length < l.total &&
    !!selected &&
    !held.has(id) &&
    (kind !== 0 || selected.previousFranchiseId === team.id);
  function pick(p: Player) {
    select(p.id);
    setPrice(signingPrice(p, kind));
    search("");
    chooseType(true);
  }
  function changeKind(next: number) {
    chooseType(true);
    showCount(36);
    setKind(next);
    confirm(false);
    if (!player && next === 0) search("");
    if (!player && next === 0 && selected?.previousFranchiseId !== team.id) {
      select("");
      setPrice(0);
    } else if (selected) {
      setPrice(signingPrice(selected, next));
    }
  }
  const apply = (undo = false) => {
    if (!undo && !valid) return;
    return run({
      op: undo ? "remove" : "sign",
      actingTeam:team.id,
      player: id,
      price,
      kind: ["retained", "direct", "extra"][kind],
    });
  };
  return (
    <ModalBox title={player ? "Edit signing" : "Add signing"}>
      <div className="ad-line ad-inset ad-themed" style={colors(team)}>
        <Crest team={team} />
        <div>
          <h3>{teamName(team)}</h3>
          <small>{code(team)}</small>
        </div>
      </div>
      <strong>Choose a signing type</strong>
      <div className="hd-kinds">
        {[0, 3, 1, 2].map((i) => {
          const trade = i === 3;
          const full =
            !trade && (counts[i] >= slots[i] || used.length >= l.total);
          return (
            <button
              className="hd-choice"
              key={i}
              aria-pressed={chosen && kind === i}
              disabled={
                trade
                  ? !!player || settings.allowTradesBeforeAuction === false
                  : full ||
                    (i === 0 &&
                      !!player &&
                      player.previousFranchiseId !== team.id)
              }
              onClick={() => (trade ? show("trade", {team}) : changeKind(i))}
            >
              <span>{["🔒", "✍️", "💰", "🔄"][i]}</span>
              <strong>
                {
                  [
                    "Retained",
                    "Purse-paid direct signing",
                    "Additional direct signing",
                    "Traded",
                  ][i]
                }
              </strong>
              <small>
                {trade
                  ? "Uses a retention slot"
                  : full
                    ? "All slots filled"
                    : counts[i] + " of " + slots[i] + " used"}
              </small>
            </button>
          );
        })}
      </div>
      {chosen && (
        <>
          {!player && (
            <>
              <strong>Choose a player</strong>
              <input
                type="search"
                placeholder="Find by name or country"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  showCount(36);
                }}
              />
              {kind === 0 && (
                <small>WITH {teamName(team).toUpperCase()} LAST SEASON</small>
              )}
              <div className="hd-player-choices">
                {choices
                  .sort(
                    (a, b) =>
                      Number(b.id === id) - Number(a.id === id) ||
                      a.name.localeCompare(b.name),
                  )
                  .slice(0, visible)
                  .map((p) => (
                    <button
                      key={p.id}
                      disabled={held.has(p.id)}
                      aria-pressed={p.id === id}
                      onClick={() => pick(p)}
                    >
                      <DealCard
                        p={p}
                        team={team}
                        price={signingPrice(p, kind)}
                        label={
                          held.has(p.id)
                            ? "Pending trade"
                            : kind === 0 && p.lastPSLPrice
                              ? "Last season"
                              : kind === 2
                                ? "Additional"
                                : "Base"
                        }
                      >
                        {p.id === id && <span>✓</span>}
                      </DealCard>
                    </button>
                  ))}
                {visible < choices.length && (
                  <button
                    className="ad-btn"
                    onClick={() => showCount((n) => n + 36)}
                  >
                    Show more · {choices.length - visible} remaining
                  </button>
                )}
                {!choices.length && <small>No eligible players found.</small>}
              </div>
            </>
          )}
          {player && (
            <DealCard
              p={player}
              team={team}
              price={signingPrice(player, kind)}
              label={kind === 0 ? "Last season" : "Base"}
            />
          )}
          {kind < 2 && (
            <Amount
              key={id + ":" + kind}
              label="Signing price"
              value={price}
              set={setPrice}
            />
          )}
          {selected && price >= 0 && (
            <small>
              Budget left ·{" "}
              {money(
                team.remainingPurse +
                  (player ? cost(player) : 0) -
                  price +
                  (Number(kind === 1) -
                    Number(
                      player?.status === "direct_signing" &&
                        !player.additionalSigning,
                    )) *
                    (roster(players, team).some(
                      (p) =>
                        p.id !== id &&
                        p.status === "direct_signing" &&
                        !p.additionalSigning,
                    )
                      ? 0
                      : l.bonus),
              )}
            </small>
          )}
        </>
      )}
      <Actions
        label={player ? "Save changes" : "Add signing"}
        onSave={() => apply()}
        disabled={busy || !valid || (kind < 2 && price <= 0)}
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
  const { activeFranchise, role, auctionStatus } = useAuction();
  const { locked, room, active } = useDesk();
  const host = role === "admin";
  const team = host ? (popup.team ?? room.franchises[0]) : activeFranchise;
  if ((!host && role !== "team_owner") || !team) return null;
  const post = active && auctionStatus === "Completed";
  if (popup.kind === "trade" && (post ? room.settings.allowTradesAfterAuction === true :
      !locked && room.settings.allowTradesBeforeAuction !== false))
    return <TradeForm trade={popup.trade} team={team} />;
  if (locked || (!host && room.settings.signingsLocked) || popup.team?.id !== team.id) return null;
  if (popup.kind === "sign" && popup.team)
    return <SignForm team={popup.team} player={popup.player} />;
  return null;
}

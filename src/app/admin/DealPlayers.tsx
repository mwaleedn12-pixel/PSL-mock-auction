import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import type {
  AuctionSettings,
  Franchise,
  Player,
  TradeOffer,
} from "@/types/auction";
import { PSL_11_SQUADS } from "@/data/psl11Squads";
import { FULL_CATALOGUE } from "@/data/initialPlayers";
import { historyRows } from "./History";
import {
  leagueMoney,
  useDesk,
  code,
  colors,
  cost,
  limits,
  roster,
  teamName,
} from "./model";
import { Photo, Crest } from "./ui";

export const signingPrice = (p: Player, kind: number) =>
  kind === 2 ? 0 : kind === 0 && p.lastPSLPrice ? p.lastPSLPrice : p.basePrice;
export const tradePrice = (p: Player) =>
  p.soldToFranchiseId ? cost(p) : (p.lastPSLPrice ?? 0);
export const dealIds = (t?: TradeOffer, give = true) => {
  const id = give ? t?.offeredPlayerId : t?.requestedPlayerId;
  return (
    (give ? t?.offeredPlayerIds : t?.requestedPlayerIds) ?? (id ? [id] : [])
  );
};
export function heldPlayers(offers: TradeOffer[] = [], except?: string) {
  return new Set(
    offers
      .filter((t) => t.status === "pending" && t.id !== except)
      .flatMap((t) => [...dealIds(t), ...dealIds(t, false)]),
  );
}
export function DealCard({
  p,
  team,
  price,
  label,
  children,
}: {
  p: Player;
  team: Franchise;
  price: number;
  label: string;
  children?: React.ReactNode;
}) {
  const money = leagueMoney(useDesk().room.settings);
  return (
    <span className="hd-deal-card hd-sweep" style={colors(team)}>
      <Photo p={p} />
      <span>
        <strong>{p.name}</strong>
        <small>
          {[p.primaryRole, p.nationality].filter(Boolean).join(" · ")}
        </small>
      </span>
      <span>
        <small>{label}</small>
        <b>{money(price)}</b>
      </span>
      {children}
    </span>
  );
}
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function tradePool(
  players: Player[],
  team: Franchise,
  settings: AuctionSettings,
  held: Set<string>,
  post = false,
) {
  if (post) return roster(players,team).map(p=>({p,reason:held.has(p.id) ? "In a pending trade" : ""}));
  const candidates = players
    .filter(
      (p) =>
        p.previousFranchiseId === team.id || p.soldToFranchiseId === team.id,
    )
    .map((p) => ({
      p,
      reason: held.has(p.id)
        ? "In a pending trade"
        : p.soldToFranchiseId === team.id
          ? ""
          : p.soldToFranchiseId || p.status !== "upcoming"
            ? "Unavailable"
            : !p.lastPSLPrice
              ? "Price missing"
              : "",
    }));
  const names = new Set(candidates.map(({ p }) => normalize(p.name)));
  const ids = new Set(candidates.map(({ p }) => p.id));
  for (const row of historyRows(settings)) {
    if (
      row.team !== team.id ||
      (row.playerId ? ids.has(row.playerId) : names.has(normalize(row.name)))
    )
      continue;
    const source = FULL_CATALOGUE.find(
      (p) => normalize(p.name) === normalize(row.name),
    );
    const previous = PSL_11_SQUADS[team.id]?.find(
      (p) => normalize(p.name) === normalize(row.name),
    );
    const p = {
      ...source,
      primaryRole: source?.primaryRole ?? previous?.role,
      photoUrl: source?.photoUrl ?? previous?.photoUrl,
      nationality: source?.nationality ?? previous?.nationality ?? "",
      name: row.name,
      id: "outside-" + row.name,
      lastPSLPrice: row.price,
      soldToFranchiseId: undefined,
    } as Player;
    candidates.push({ p, reason: "Outside player pool" });
  }
  return candidates;
}
export function TradeSide({
  from,
  to,
  choices,
  picked,
  set,
}: {
  from: Franchise;
  to: Franchise;
  choices: ReturnType<typeof tradePool>;
  picked: string[];
  set: (ids: string[]) => void;
}) {
  const [open, toggle] = useState(false);
  const [query, search] = useState("");
  const matches = choices.filter(
    ({ p }) =>
      !picked.includes(p.id) &&
      normalize(p.name + " " + (p.nationality || "")).includes(
        normalize(query),
      ),
  );
  return (
    <section className="hd-transfer" style={colors(to)}>
      <strong className="ad-line">
        <Crest team={to} /> {teamName(to)} gets
      </strong>
      {picked.map((id) => {
        const choice = choices.find((c) => c.p.id === id);
        return (
          choice && (
            <DealCard
              key={id}
              p={choice.p}
              team={from}
              price={tradePrice(choice.p)}
              label={
                choice.reason ||
                (choice.p.soldToFranchiseId
                  ? "Signing price"
                  : "Last season’s price")
              }
            >
              <button
                aria-label={"Remove " + choice.p.name}
                onClick={() => set(picked.filter((x) => x !== id))}
              >
                <X />
              </button>
            </DealCard>
          )
        );
      })}
      <button
        className="ad-btn"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {open ? <Check /> : <Plus />}
        {open
          ? "Done"
          : picked.length
            ? "Add another player"
            : "Add a player for " + code(to)}
      </button>
      {open && (
        <>
          <input
            type="search"
            aria-label={"Search " + teamName(from)}
            placeholder="Search name or country"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <small>
            {teamName(from)} · {matches.length} players
          </small>
          <div className="hd-player-choices">
            {matches.map(({ p, reason }) => (
              <button
                key={p.id}
                disabled={!!reason}
                onClick={() => set([...picked, p.id])}
              >
                <DealCard
                  p={p}
                  team={from}
                  price={tradePrice(p)}
                  label={
                    reason || (p.soldToFranchiseId ? "Signed" : "Last season")
                  }
                >
                  {!reason && <Plus />}
                </DealCard>
              </button>
            ))}
            {!matches.length && <small>No matching players.</small>}
          </div>
        </>
      )}
    </section>
  );
}

export function previewDeal(
  players: Player[],
  team: Franchise,
  out: Player[],
  incoming: Player[],
  cash: number,
  settings: AuctionSettings,
  post = false,
) {
  const before = roster(players, team);
  const after = before.filter((p) => !out.includes(p)).concat(incoming);
  const l = limits(settings);
  const paid = (p: Player) =>
    p.status === "direct_signing" && !p.additionalSigning;
  const retained = (pool: Player[]) =>
    pool.filter((p) => p.status === "retained" || !p.soldToFranchiseId).length;
  const spent = (pool: Player[]) =>
    pool.reduce((total, p) => total + tradePrice(p), 0);
  const left =
    team.remainingPurse +
    spent(before) -
    spent(after) +
    cash +
    (Number(after.some(paid)) - Number(before.some(paid))) * l.bonus;
  const invalid =
    left < 0 ||
    retained(after) > l.retained ||
    after.length > (post ? settings.maxSquadSize : Math.min(l.total, settings.maxSquadSize)) ||
    (post && after.length < Math.min(before.length,settings.minSquadSize)) ||
    after.filter((p) => p.isOverseas).length > l.max ||
    after.filter(paid).length > l.direct - l.extra ||
    after.filter((p) => p.additionalSigning).length > l.extra;
  return { team, left, invalid, used: retained(before), next: retained(after) };
}

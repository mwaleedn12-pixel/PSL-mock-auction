import type { AuctionSetup } from "@/context/AuctionContext";
import type { Player, TradeOffer } from "@/types/auction";

// Unpublished drafts have no server room. The desk's save routine rebalances
// the signing costs and validates both squads before writing the draft.
export function draftRosterChange(room: AuctionSetup, cmd: Record<string, unknown>): Partial<AuctionSetup> {
  const team = room.franchises.find(t => t.id === cmd.actingTeam);
  if (!team) throw Error("Select a franchise.");
  if (cmd.op === "sign" || cmd.op === "remove") {
    const player = room.players.find(p => p.id === cmd.player);
    if (!player || player.tradedIn || (player.soldToFranchiseId && player.soldToFranchiseId !== team.id))
      throw Error("The player is unavailable.");
    const remove = cmd.op === "remove";
    const retained = !remove && cmd.kind === "retained";
    const extra = !remove && cmd.kind === "extra";
    const price = extra ? 0 : Number(cmd.price);
    if (retained && player.previousFranchiseId !== team.id) throw Error("Choose a player from the previous squad.");
    if (!remove && !extra && (!Number.isSafeInteger(price) || price <= 0)) throw Error("Enter a signing price.");
    const updated: Player = {
      ...player, status: remove ? "upcoming" : retained ? "retained" : "direct_signing",
      isRetained: retained, isDirectSigning: !remove && !retained, additionalSigning: extra,
      soldToFranchiseId: remove ? undefined : team.id, soldPrice: remove ? undefined : price,
      currentPrice: remove ? player.basePrice : price
    };
    return {players:room.players.map(p=>p===player ? updated : p)};
  }
  const other = room.franchises.find(t=>t.id===cmd.team && t.id!==team.id);
  if (cmd.op !== "offer" || !other || room.settings.allowTradesBeforeAuction === false)
    throw Error("Select an available trade partner.");
  const give = cmd.giveIds as string[], take = cmd.takeIds as string[];
  const cash = Number(cmd.cash || 0), requested = Number(cmd.requestedCash || 0);
  const deal: TradeOffer = {
    id:crypto.randomUUID(), createdAt:Date.now(), status:"approved_by_admin",
    fromFranchiseId:team.id, toFranchiseId:other.id, offeredPlayerIds:give, requestedPlayerIds:take,
    offeredPlayerId:give[0], requestedPlayerId:take[0], offeredCash:cash, requestedCash:requested
  };
  const players = room.players.map((p): Player => {
    if (!give.includes(p.id) && !take.includes(p.id)) return p;
    const outgoing = give.includes(p.id);
    if ((p.soldToFranchiseId || p.previousFranchiseId) !== (outgoing ? team.id : other.id))
      throw Error("Check the players and trade partner.");
    const transfer = {...p, tradedIn:true, soldToFranchiseId:outgoing ? other.id : team.id};
    if (p.soldToFranchiseId) return transfer;
    if (!p.lastPSLPrice) throw Error("Missing previous price.");
    return {...transfer,status:"retained",isRetained:true,soldPrice:p.lastPSLPrice,currentPrice:p.lastPSLPrice};
  });
  return {players,tradeOffers:[deal,...room.tradeOffers]};
}

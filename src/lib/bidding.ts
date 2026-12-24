import type { AuctionEventLog, Bid, Player } from "@/types/auction";

export type OwnerMove = {
  team: string;
  player: string;
  lot?: number;
  previousBid?: string;
} & ({ type: "bid"; bid: Bid } | { type: "skip" | "out" });

// Use the exact database snapshot: other clients may be on a different timer tick.
// The owner RPC verifies the complete prefix of both histories under a row lock.
export function ownerMove(
  state: Record<string, unknown>,
  move: OwnerMove,
  now = Date.now(),
) {
  const player = (state.players as Player[])[Number(state.currentPlayerIndex)];
  const bids = (state.currentBids || []) as Bid[];
  const last = bids[bids.length - 1];
  const statuses = (state.franchiseStatuses || {}) as Record<string, string>;
  const settings = state.settings as {
    openedAt?: number;
    currency?: string;
    defaultTimerSeconds?: number;
  };
  if (
    state.auctionStatus !== "Live" ||
    !state.isTimerRunning ||
    state.rtmState ||
    !(Number(state.timerExpiresAt) > now) ||
    !player ||
    player.status !== "upcoming" ||
    player.id !== move.player ||
    settings.openedAt !== move.lot
  )
    throw Error("Bidding is closed for this player.");
  if (last?.id !== move.previousBid)
    throw Error("The bid changed. Check the new price.");
  if (last?.franchiseId === move.team)
    throw Error("Your franchise already leads.");
  if (statuses[move.team] === "out")
    throw Error("Your franchise is out for this player.");
  const team = (state.franchises as { id: string; name: string }[]).find(
    (t) => t.id === move.team,
  );
  if (!team) throw Error("Your team is not in this auction.");
  const bid = move.type === "bid" ? move.bid : undefined;
  const action = bid
    ? "bid " + (settings.currency || "PKR") + " " + bid.amount / 1e7 + " Cr for"
    : move.type === "skip"
      ? "skipped"
      : "withdrew from";
  const event: AuctionEventLog = {
    id: "log-" + crypto.randomUUID(),
    timestamp: now,
    type: move.type,
    playerId: player.id,
    playerName: player.name,
    franchiseId: team.id,
    franchiseName: team.name,
    amount: bid?.amount,
    description: team.name + " " + action + " " + player.name + ".",
  };
  const deadline = now + (settings.defaultTimerSeconds || 30) * 1000;
  return {
    ...state,
    franchiseStatuses: {
      ...statuses,
      [team.id]: bid ? "active" : move.type === "skip" ? "skipped" : "out",
    },
    eventLogs: [...((state.eventLogs || []) as AuctionEventLog[]), event],
    ...(bid
      ? {
          currentBids: [...bids, bid],
          timerExpiresAt: deadline,
          timer: Math.ceil((deadline - now) / 1000),
        }
      : {}),
  };
}

export function afterUndo(
  settings: import("@/types/auction").AuctionSettings,
  id: string,
  current: Player | null,
) {
  const deferred = current?.status === "upcoming" ? [current.id] : [];
  const rest = [
    ...deferred,
    ...(settings.openingQueue ?? []),
    ...(settings.customQueue ?? []),
  ];
  return {
    ...settings,
    openedAt: undefined,
    openingQueue: [],
    customQueue: Array.from(new Set([...rest.filter((p) => p !== id), id])),
  };
}

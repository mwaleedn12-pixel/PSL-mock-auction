import type { Player } from "@/types/auction";
import { PSL_11_SQUADS } from "./psl11Squads";

// Mock opening price. Retentions use the separate, published contract amount.
export const INITIAL_PLAYERS: Player[] = Object.entries(PSL_11_SQUADS).flatMap(
  ([previousFranchiseId, squad]) => squad.map((p): Player => ({
    id: p.id, name: p.name, nationality: p.nationality, isOverseas: p.isOverseas,
    primaryRole: p.role, previousFranchiseId, age: 0, photoUrl: "", battingStyle: "",
    bowlingStyle: "", status: "upcoming", auctionRound: 1, category: p.category,
    basePrice: 6000000, currentPrice: 6000000,
  }))
);

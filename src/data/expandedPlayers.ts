import { applyLocalCaps } from "./localCaps";
import type { Player, PlayerCategory } from "@/types/auction";
import { FULL_CATALOGUE } from "./initialPlayers";
import additions from "./pslAdditions.json";

const categories: Record<number,PlayerCategory> = {
  42000000:"Platinum", 22000000:"Diamond", 11000000:"Gold", 6000000:"Silver",
};

// Keep the original starter room and every original photo independent of imports.
export const addedPlayers: Player[] = additions.map(p => applyLocalCaps({
  ...p, primaryRole:p.primaryRole as Player["primaryRole"], category:categories[p.basePrice],
  age:0, currentPrice:p.basePrice, status:"upcoming", auctionRound:1,
}));
export const catalogue = [...FULL_CATALOGUE,...addedPlayers].sort((a,b)=>a.name.localeCompare(b.name));

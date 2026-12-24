import { applyLocalCaps } from "./localCaps";
import type { Player, PlayerCategory } from "@/types/auction";
import catalogue from "./psl12.json";
import { PSL_11_SQUADS } from "./psl11Squads";
import { INITIAL_FRANCHISES } from "./initialFranchises";

const history = Object.entries(PSL_11_SQUADS).flatMap(([id, squad]) =>
  squad.map((player) => ({ id, player })),
);
const categories: Record<number, PlayerCategory> = {
  42000000: "Platinum",
  22000000: "Diamond",
  11000000: "Gold",
  6000000: "Silver",
};

// Keep the base catalogue independent of any auction's sales, retentions and trades.
export const FULL_CATALOGUE: Player[] = catalogue.map((row) => {
  const previous = history.filter(
    ({ player }) =>
      player.name.toLowerCase() === row.name.toLowerCase() &&
      player.nationality === row.nationality,
  );
  const last = previous.length === 1 ? previous[0] : undefined;
  return applyLocalCaps({
    ...row,
    primaryRole: row.primaryRole as Player["primaryRole"],
    category: categories[row.basePrice],
    currentPrice: row.basePrice,
    status: "upcoming",
    auctionRound: 1,
    age: last?.player.age || 0,
    previousFranchiseId: last?.id,
    lastPSLTeam: INITIAL_FRANCHISES.find((f) => f.id === last?.id)?.name,
    lastPSLPrice: last?.player.pricePKR,
    cricinfoUrl: last?.player.cricinfoUrl,
  });
});

export const INITIAL_PLAYERS = FULL_CATALOGUE.filter(
  (_, i) => !catalogue[i].extended,
);

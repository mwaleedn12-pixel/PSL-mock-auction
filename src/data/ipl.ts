import { iplClubs } from "./iplColors";
import type {
  AuctionSettings,
  Franchise,
  Player,
  PlayerRole,
} from "@/types/auction";
import { INITIAL_FRANCHISES } from "./initialFranchises";
import catalogue from "./iplCatalogue.json";

// Official TATA IPL 2026 auction list and winning bids, used as a mock 2027 starting point.
// https://www.iplt20.com/auction/2026
// https://www.iplt20.com/cms/files/jot2qw8s50z1/6I7aEzrceYYpeUVi2qZm3/ce1814c9d6d5b2a8e112f45202804884/TATA-IPL-2026-Auction-List-8.12.25.pdf
export const iplTeams: Franchise[] = iplClubs.map(
  ([shortName, name, primaryColor, secondaryColor]) => ({
    ...INITIAL_FRANCHISES[0],
    id: shortName.toLowerCase(),
    name,
    shortName,
    city: name.split(" ")[0],
    logo: "/ipl/" + shortName + ".svg",
    primaryColor,
    secondaryColor,
    initialPurse: 125e7,
    remainingPurse: 125e7,
    minSquadSize: 18,
    maxSquadSize: 25,
    minOverseas: 0,
    maxOverseas: 8,
    ownerName: "",
    isClaimed: false,
    initialRtmCards: 0,
    rtmCardsLeft: 0,
  }),
);
export const isIPL = (s?: AuctionSettings) => s?.season === "TATA IPL 2027";
export const leagueLogo = (s: AuctionSettings) =>
  isIPL(s) ? "/ipl/ipl.png" : "/hammerdown/psl.png";
export const currency = (s?: AuctionSettings) => (isIPL(s) ? "INR" : "PKR");
const role: Record<string, PlayerRole> = {
  BATTER: "Batter",
  BOWLER: "Bowler",
  "ALL-ROUNDER": "All-Rounder",
  WICKETKEEPER: "Wicketkeeper",
};
export const iplPlayers: Player[] = catalogue.map((row) => {
  const [
    n,
    name,
    nationality,
    age,
    specialism,
    hand,
    bowlingStyle,
    capped,
    lakh,
    club,
    bid,
    photo,
  ] = row as [
    number,
    string,
    string,
    number,
    string,
    string,
    string,
    string,
    number,
    string,
    number,
    string,
  ];
  const prev = iplTeams.find((f) => f.shortName === club);
  return {
    id: "ipl-" + n,
    name,
    nationality,
    age,
    primaryRole: role[specialism],
    category: capped === "Uncapped" ? "Emerging" : "Gold",
    isUncapped: capped === "Uncapped",
    isOverseas: nationality !== "India",
    battingStyle: hand === "LHB" ? "Left-hand bat" : "Right-hand bat",
    bowlingStyle,
    status: "upcoming",
    basePrice: lakh * 1e5,
    currentPrice: lakh * 1e5,
    previousFranchiseId: prev?.id,
    lastPSLPrice: bid ? Math.round(bid * 1e7) : undefined,
    lastPSLTeam: prev?.name,
    photoUrl: photo
      ? "https://www.iplt20.com/api/team-assets?pathname=player%2F9594%2F" +
        (
          {
            CSK: 1622,
            DC: 1396,
            GT: 2879,
            KKR: 1873,
            LSG: 2880,
            MI: 1854,
            PBKS: 2040,
            RR: 1558,
            RCB: 2138,
            SRH: 1153,
          } as Record<string, number>
        )[club] +
        "%2F" +
        photo +
        ".png&brand=ipl"
      : "",
  };
});
export const iplHistory = iplPlayers.flatMap((p) =>
  p.previousFranchiseId
    ? [{ name: p.name, team: p.previousFranchiseId, price: p.lastPSLPrice! }]
    : [],
);
export const iplTiers = [30, 40, 50, 75, 100, 125, 150, 200].map((lakh) => ({
  price: lakh * 1e5,
  increment: (lakh < 100 ? 5 : lakh < 200 ? 10 : 20) * 1e5,
}));

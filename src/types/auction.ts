export type UserRole = 'admin' | 'team_owner' | 'spectator';

export type RulePreset = 'PSL11' | 'PSL12' | 'IPL2027' | 'Custom';

export type PlayerCategory = 'Platinum' | 'Diamond' | 'Gold' | 'Silver' | 'Emerging' | 'Supplementary';

export type PlayerRole = 'Batter' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export type AuctionStatus = 'Draft' | 'Configuration' | 'Ready' | 'Live' | 'Paused' | 'Completed' | 'Cancelled';

export type PlayerAuctionState = 'upcoming' | 'live' | 'sold' | 'unsold' | 'retained' | 'direct_signing';

export interface PlayerStats {
  matches: number;
  runs?: number;
  battingAverage?: number;
  strikeRate?: number;
  highestScore?: string | number;
  hundreds?: number;
  fifties?: number;
  fours?: number;
  sixes?: number;
  recentPerformances?: string[];
  wickets?: number;
  bowlingAverage?: number;
  economyRate?: number;
  bowlingStrikeRate?: number;
  bestBowling?: string;
  catches?: number;
  stumpings?: number;
}

export interface Player {
  id: string;
  name: string;
  photoUrl: string;
  nationality: string;
  isOverseas: boolean;
  age: number;
  battingStyle: string;
  bowlingStyle: string;
  primaryRole: PlayerRole;
  secondaryRole?: string;
  category: PlayerCategory;
  basePrice: number; // in PKR
  currentPrice: number;
  status: PlayerAuctionState;
  soldToFranchiseId?: string;
  soldPrice?: number;
  stats?: PlayerStats;
  auctionRound?: number;
  isDirectSigning?: boolean;
  additionalSigning?: boolean;
  tradedIn?: boolean;
  isRetained?: boolean;
  // PSL Rule requirement: Uncapped Under-23 status
  isUnder23?: boolean;
  isUncapped?: boolean;
  capStatusEdited?: boolean;
  // User Requirement: PSL Kit & PSL vs T20 stats tracking
  hasPlayedPSL?: boolean;
  statsType?: 'PSL' | 'T20';
  lastPSLTeam?: string;
  lastPSLPrice?: number;
  kitDescription?: string;
  // ESPNcricinfo profile link
  cricinfoUrl?: string;
  // Right to Match (RTM) previous franchise
  previousFranchiseId?: string;
  wasRtmUsed?: boolean;
  // Additional Profile Information
  estimatedValue?: number;
  strengths?: string[];
  weaknesses?: string[];
  franchiseHistory?: string[];
}

export interface Franchise {
  id: string;
  name: string;
  shortName: string;
  city: string;
  /** Local franchise crest asset in /public/team-logos. */
  logo: string;
  primaryColor: string;
  secondaryColor: string;
  ownerName: string;
  claimedByUserId?: string;
  isClaimed?: boolean;
  initialPurse: number;
  remainingPurse: number;
  squadCount: number;
  minSquadSize: number;
  maxSquadSize: number;
  minOverseas: number;
  maxOverseas: number;
  playingXI?: string[];
  xiSlots?: string[];
  captainId?: string;
  viceCaptainId?: string;
  // RTM (Right to Match) Cards
  rtmCardsLeft?: number;
  initialRtmCards?: number;
}

export interface Bid {
  id: string;
  playerId: string;
  franchiseId: string;
  franchiseName: string;
  amount: number;
  timestamp: number;
}

export interface AuctionSettings {
  deleted?: boolean;
  id: string;
  name: string;
  roomCode: string;
  season: string;
  rulePreset: RulePreset;
  currency: string;
  totalPursePerTeam: number;
  maxQualifyingPurse: number;
  minSpendRequirement: number;
  minSquadSize: number;
  maxSquadSize: number;
  minOverseasPlayingXI: number;
  maxOverseasPlayingXI: number;
  minUncappedU23Squad: number;
  minUncappedU23PlayingXI: number;
  maxRetentions: number;
  maxDirectForeignSignings: number;
  openingQueue?: string[];
  customQueue?: string[];
  openingDelaySeconds?: number;
  autoOpenNext?: boolean;
  autoCloseBidding?: boolean;
  playTeamAnthem?: boolean;
  openedAt?: number;
  defaultTimerSeconds: number;
  timerResetSeconds: number;
  extensionSeconds: number;
  extensionTriggerSeconds: number;
  autoSellOnAllOut: boolean;
  soundEffectsEnabled: boolean;
  voiceAnnouncements: boolean;
  // Player Occurrence Order: Sequential or Randomized draw
  playerOccurrenceOrder: 'sequential' | 'random';
  // RTM (Right to Match) framework
  enableRTM: boolean;
  rtmCardsPerFranchise: number;
  scheduledStartTime?: string;
  // Automated Bot Bidding (testing mode)
  botBiddingEnabled?: boolean;
  manualFranchiseId?: string; // defaults to 'iu' (Islamabad United)
  // Dynamic Admin Rules
  allowRetentions?: boolean;
  allowTradesBeforeAuction?: boolean;
  allowTradesAfterAuction?: boolean;
  reEnterUnsoldRule?: 'all' | 'selected' | 'none';
  unsoldDiscountPercent?: number;
  basePrices?: { price: number; increment: number }[];
  minOverseasSquad?: number;
  maxOverseasSquad?: number;
  maxSignings?: number;
  lastSeason?: {team:string;name:string;price:number;playerId?:string}[];
  maxAdditionalSignings?: number;
  signingsLocked?: boolean;
  directSigningBonus?: number;
  createdAt?: number;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  createdAt: number;
}

export interface AuctionMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  franchiseId?: string;
  franchiseName?: string;
  channel: 'owners' | 'spectators';
  text: string;
  timestamp: number;
}

export type RtmChoice="exercise"|"decline"|"raise"|"hold"|"match"|"pass";
export interface RtmState {
  answer?: { choice:RtmChoice;amount?:number };
  active: boolean;
  playerId: string;
  originalFranchiseId: string;
  originalFranchiseName: string;
  highestBidderFranchiseId: string;
  highestBidderFranchiseName: string;
  initialBidAmount: number;
  revisedBidAmount?: number;
  stage: 'prompt_rtm' | 'awaiting_raise' | 'rtm_decision';
  expiresAt?: number; // timestamp when 30-sec RTM timer expires
}

export interface WatchlistItem {
  playerId: string;
  franchiseId: string;
  maxIntendedBid?: number;
  notes?: string;
  priority: 'High' | 'Medium' | 'Low';
  addedAt: number;
}

export interface TradeOffer {
  id: string;
  fromFranchiseId: string;
  toFranchiseId: string;
  offeredPlayerIds?: string[];
  requestedPlayerIds?: string[];
  offeredPlayerId?: string;
  offeredCash?: number;
  requestedPlayerId?: string;
  requestedCash?: number;
  status: 'pending' | 'accepted' | 'rejected' | 'approved_by_admin' | 'cancelled';
  notes?: string;
  createdAt: number;
}

export interface AuctionEventLog {
  id: string;
  timestamp: number;
  type: 'bid' | 'out' | 'skip' | 'sold' | 'unsold' | 'pause' | 'resume' | 'start' | 'round2' | 'trade' | 'retention' | 'admin' | 'rtm';
  playerId?: string;
  playerName?: string;
  franchiseId?: string;
  franchiseName?: string;
  amount?: number;
  wasRtmUsed?: boolean;
  description: string;
}

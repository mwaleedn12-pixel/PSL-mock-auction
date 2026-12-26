"use client";

import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from "react";
import {
  Franchise,
  Player,
  Bid,
  UserRole,
  AuctionStatus,
  AuctionSettings,
  AuctionEventLog,
  WatchlistItem,
  TradeOffer,
  RulePreset,
  RtmState, RtmChoice,
  PlayerRole,
  AdminUser,
  AuctionMessage,
} from "@/types/auction";
import { INITIAL_FRANCHISES } from "@/data/initialFranchises";
import { INITIAL_PLAYERS } from "@/data/initialPlayers";
import { visibleInAuction } from "@/lib/platform";
import { PSL_11_SQUADS, Psl11SquadPlayer } from "@/data/psl11Squads";
import { afterUndo, ownerMove, type OwnerMove } from "@/lib/bidding";
import { chooseSaleClip, hasClip, saleDuration } from "@/lib/anthem";
import { soundEngine } from "@/lib/audio";
import { validateBid, getNextMinimumIncrement } from "@/lib/rules";
import confetti from "canvas-confetti";
import {
  getSupabase,
  isSupabaseConfigured,
  fetchRemoteAuctionState,
  saveRemoteAuctionState,
  recordSupabaseBid,
  DEFAULT_ROOM_ID,
  scoped, scopedProfile, roomRow, originalProfile, multiRoomEnabled,
} from "@/lib/supabase";
import { applyLocalCaps } from "@/data/localCaps";
import { RealtimeChannel } from "@supabase/supabase-js";

export interface AuctionSetup {
  settings: AuctionSettings;
  franchises: Franchise[];
  players: Player[];
  tradeOffers: TradeOffer[];
}

interface AuctionAnnouncement {
  id?: string;
  startedAt?: number;
  expiresAt?: number;
  anthemClip?: string;
  type: "sold" | "unsold";
  player: Player;
  franchise?: Franchise;
  amount?: number;
}

interface AuctionContextType {
  renameProfile: (name:string)=>void;
  deleteSharedAuction: (blank:AuctionSetup)=>Promise<boolean>;
  saveSetup: (setup: AuctionSetup) => void;
  // Authentication & RBAC (3 Roles: admin, team_owner, spectator)
  role: UserRole;
  authenticatedFranchiseId: string | null;
  activeFranchise: Franchise | undefined;
  loginWithAccount: (email: string, password: string, expectedRole: "admin" | "team_owner") => Promise<{ success: boolean; message: string }>;
  signupAdmin: (email: string, password: string, name: string, whatsapp?: string) => Promise<{ success: boolean; message: string }>;
  sendPasswordReset: (email: string) => Promise<{ success: boolean; message: string }>;
  registerTeamOwner: (email: string, password: string, name: string, inviteCode: string, franchiseId: string) => Promise<{ success: boolean; message: string }>;
  issueFranchiseInvite: (franchiseId: string) => Promise<{ success: boolean; code?: string; message: string }>;
  loginAsAdmin: (password: string) => { success: boolean; message: string };
  loginAsTeamOwner: (passkey: string, roomCode?: string) => { success: boolean; message: string };
  logoutToSpectator: () => void;
  switchRoleDirectly: (newRole: UserRole, franchiseId?: string) => void;

  // Presets & Auction State
  rulePreset: RulePreset;
  setRulePreset: (preset: RulePreset) => void;
  auctionStatus: AuctionStatus;
  franchises: Franchise[];
  players: Player[];
  currentPlayer: Player | null;
  currentPlayerIndex: number;
  currentBids: Bid[];
  highestBid: Bid | null;
  franchiseStatuses: Record<string, 'active' | 'skipped' | 'out'>;
  timer: number;
  timerExpiresAt: number | null;
  isTimerRunning: boolean;
  settings: AuctionSettings;
  watchlists: WatchlistItem[];
  wishlistBusy:boolean;
  wishlistIssue:string;
  editTarget:(item:WatchlistItem)=>Promise<boolean>;
  tradeOffers: TradeOffer[];
  eventLogs: AuctionEventLog[];

  // Right to Match (RTM) State & Actions
  rtmState: RtmState | null;
  respondRtm:(choice:RtmChoice,amount?:number)=>Promise<string>;
  // Player Queue Organization
  shuffleUpcomingPlayers: () => void;
  reEnterUnsoldPlayers: (selectedPlayerIds?: string[], discountPercent?: number) => void;

  // Actions
  startAuction: (waitForOpening?:boolean) => void;
  openRun: (ids:string[])=>void;
  setOpeningQueue: (ids:string[])=>void;
  stopAutoRun: () => Promise<string>;
  pauseAuction: () => void;
  finishAuction: () => void;
  resumeAuction: () => void;
  reopenBidding: () => void;
  bidPending:boolean;
  placeBid: (franchiseId?: string, customAmount?: number) => Promise<{ success: boolean; message: string }>;
  skipCurrentPlayer: (franchiseId?: string) => void;
  outCurrentPlayer: (franchiseId?: string) => void;
  finalizePlayer: (forceSold?: boolean, winningBid?: Bid | null) => void;
  undoLastAuctionResult: () => { success: boolean; message: string };
  goToNextPlayer: () => void;
  goToPreviousPlayer: () => void;
  selectPlayerForAuction: (playerId: string) => void;
  startRoundTwo: () => void;
  resetAuction: () => void;

  // Management & Retentions
  addPlayer: (newPlayer: Partial<Player>) => void;
  importPlayersList: (newPlayers: Player[]) => void;
  retainPlayer: (franchiseId: string, playerId: string, price: number) => void;
  directSignPlayer: (franchiseId: string, playerId: string, price: number) => void;
  applyOfficialPsl11Retentions: () => { count: number; totalPurseSpent: number };
  retainPsl11SquadPlayer: (franchiseId: string, player: Psl11SquadPlayer) => void;
  toggleWatchlist: (franchiseId: string, playerId: string, maxBid?: number, notes?: string, priority?: 'High' | 'Medium' | 'Low') => void;
  savePlayingXI: (franchiseId: string, playerIds: string[], captainId?: string, viceCaptainId?: string) => void;
  proposeTrade: (trade: Omit<TradeOffer, "id" | "createdAt" | "status">) => void;
  handleTradeAction: (tradeId: string, action: 'accept' | 'reject' | 'admin_approve' | 'cancel') => void;
  updateSettings: (newSettings: Partial<AuctionSettings>) => void;
  toggleBotBidding: () => void;
  botBiddingEnabled: boolean;
  isCloudConnected: boolean;

  // First-Come-First-Serve Team Selection & Owner Identity
  claimFranchise: (franchiseId: string, ownerName: string) => { success: boolean; message: string };
  releaseFranchise: (franchiseId: string) => void;

  // Real-time Chat Channels
  messages: AuctionMessage[];
  sendMessage: (channel: 'owners' | 'spectators', text: string) => Promise<boolean>;
  refreshAuction: (includeWishlist?: boolean) => Promise<void>;
  deleteMessage: (messageId: string) => void;

  // Broadcast Overlay for Sold / Unsold celebrations
  announcementOverlay: AuctionAnnouncement | null;
  dismissAnnouncementOverlay: () => void;

  // Theme Mode (Broadcast Dark default as requested vs Stadium Light)
  themeMode: "broadcast_dark" | "stadium_light";
  toggleThemeMode: () => void;

  // Admin Account & Sign-up
  authReady: boolean;
  authIssue: string;
  roomIssue: string;
  ownerAction: (command: Record<string, unknown>) => Promise<string>;
  adminUser: AdminUser | null;

  // Live Player addition during auction
  addNewPlayerDuringAuction: (player: Partial<Player>) => void;
}

const DEFAULT_SETTINGS: AuctionSettings = {
  id: "psl-12-default",
  name: "PSL 12 Official Mock Auction Room",
  roomCode: "PSL12-AUCTION-2027",
  season: "PSL Season 12",
  rulePreset: "PSL11",
  currency: "PKR",
  totalPursePerTeam: 450000000, // 45 Crore standard
  maxQualifyingPurse: 505000000, // 50.5 Crore qualifying
  minSpendRequirement: 365000000, // 36.5 Crore
  minSquadSize: 16,
  maxSquadSize: 20,
  minOverseasPlayingXI: 3,
  maxOverseasPlayingXI: 4,
  minUncappedU23Squad: 2,
  minUncappedU23PlayingXI: 1,
  maxRetentions: 7,
  maxDirectForeignSignings: 3,
  maxAdditionalSignings: 2,
  maxSignings: 7,
  defaultTimerSeconds: 30,
  timerResetSeconds: 10,
  extensionSeconds: 10,
  extensionTriggerSeconds: 10,
  autoSellOnAllOut: true,
  soundEffectsEnabled: true,
  voiceAnnouncements: true,
  playerOccurrenceOrder: "sequential",
  enableRTM: true,
  rtmCardsPerFranchise: 2,
  scheduledStartTime: "",
  botBiddingEnabled: false, // Developer-only testing mode
  manualFranchiseId: "iu",
  allowRetentions: true,
  allowTradesBeforeAuction: true,
  allowTradesAfterAuction: true,
  reEnterUnsoldRule: "all",
  unsoldDiscountPercent: 0,
};

const STORAGE_KEY = "psl_12_mock_auction_state_v3"+(scoped?":"+DEFAULT_ROOM_ID:"");
const AUTH_SESSION_KEY = "psl_12_mock_auction_session_auth_v3";

const AuctionContext = createContext<AuctionContextType | undefined>(undefined);

export const AuctionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Each new tab starts in read-only mode until the user deliberately joins a team.
  const [role, setRole] = useState<UserRole>("spectator");
  const [authenticatedFranchiseId, setAuthenticatedFranchiseId] = useState<string | null>(null);

  // Core Auction Shared State
  const [rulePreset, setRulePresetState] = useState<RulePreset>("PSL11");
  const [auctionStatus, setAuctionStatus] = useState<AuctionStatus>("Ready");
  const [franchises, setFranchises] = useState<Franchise[]>(INITIAL_FRANCHISES);
  const [players, setPlayers] = useState<Player[]>(INITIAL_PLAYERS);
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState<number>(0);
  const [currentBids, setCurrentBids] = useState<Bid[]>([]);
  const [franchiseStatuses, setFranchiseStatuses] = useState<Record<string, 'active' | 'skipped' | 'out'>>({});
  const [timer, setTimer] = useState<number>(DEFAULT_SETTINGS.defaultTimerSeconds);
  const [timerExpiresAt, setTimerExpiresAt] = useState<number | null>(null);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [settings, setSettings] = useState<AuctionSettings>(DEFAULT_SETTINGS);
  const [watchlists, setWatchlists] = useState<WatchlistItem[]>([]);
  const [tradeOffers, setTradeOffers] = useState<TradeOffer[]>([]);
  const [eventLogs, setEventLogs] = useState<AuctionEventLog[]>([]);
  const [rtmState, setRtmState] = useState<RtmState | null>(null);
  const [isCloudConnected, setIsCloudConnected] = useState<boolean>(false);
  const [roomIssue,setRoomIssue]=useState("");
  const [authIssue,setAuthIssue] = useState("");
  const [roomLoaded,setRoomLoaded]=useState(!isSupabaseConfigured());
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured());
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [themeMode, setThemeMode] = useState<"broadcast_dark" | "stadium_light">("stadium_light");
  const [announcementOverlay, setAnnouncementOverlay] = useState<AuctionAnnouncement | null>(null);

  const toggleThemeMode = () => {
    setThemeMode((prev) => (prev === "broadcast_dark" ? "stadium_light" : "broadcast_dark"));
  };

  const dismissAnnouncementOverlay = () => {
    setAnnouncementOverlay(null);
  };
  const [messages, setMessages] = useState<AuctionMessage[]>([
    {
      id: "msg-init-1",
      senderId: "system",
      senderName: "PSL Control Room",
      senderRole: "admin",
      channel: "owners",
      text: "Welcome to HBL PSL 12 Live Franchise War Room! All official trades, retentions, and strategy discussions take place here.",
      timestamp: Date.now() - 60000,
    },
    {
      id: "msg-init-2",
      senderId: "system",
      senderName: "HBL Broadcast Feed",
      senderRole: "spectator",
      channel: "spectators",
      text: "Welcome cricket fans to the HBL PSL 12 Live Virtual Player Auction broadcast! Track all bids, player sales, and franchise squad compositions in real-time.",
      timestamp: Date.now() - 60000,
    },
  ]);

  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const supabaseChannelRef = useRef<RealtimeChannel | null>(null);
  const privateChannelRef = useRef<RealtimeChannel | null>(null);
  const supabaseSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const writingList=useRef(false);
  const listVersion=useRef(0);
  const [wishlistBusy,setWishlistBusy]=useState(false);
  const [wishlistIssue,setWishlistIssue]=useState("");
  const privateStateLoadedRef = useRef(false);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isHydratedRef = useRef<boolean>(false);
  const lastFinalizedIdxRef = useRef<number | null>(null);
  const audioSyncRef = useRef<{ playerId: string | null; bidId: string | null }>({ playerId: null, bidId: null });
  const lastCelebratedSaleRef = useRef<string | null>(null);

  // Reusable state synchronization applier
  const applySyncedState = useCallback((syncData: Record<string, unknown>) => {
    if (syncData.franchises) setFranchises(syncData.franchises as Franchise[]);
    if (syncData.players) {
      const pool=(syncData.players as Player[]).map(applyLocalCaps);
      setPlayers(previous => previous.length===pool.length && previous.every((p,i) =>
        p===pool[i] || (p.id===pool[i].id && JSON.stringify(p)===JSON.stringify(pool[i])))
        ? previous : pool);
    }
    if (syncData.auctionStatus) setAuctionStatus(syncData.auctionStatus as AuctionStatus);
    if (typeof syncData.currentPlayerIndex === "number") setCurrentPlayerIndex(syncData.currentPlayerIndex);
    if (syncData.currentBids) setCurrentBids(syncData.currentBids as Bid[]);
    if (syncData.franchiseStatuses) setFranchiseStatuses(syncData.franchiseStatuses as Record<string, "active" | "skipped" | "out">);
    if (syncData.isTimerRunning && typeof syncData.timerExpiresAt === "number") {
      setTimer(Math.max(0, Math.ceil((syncData.timerExpiresAt - Date.now()) / 1000)));
    } else if (typeof syncData.timer === "number") setTimer(syncData.timer);
    if (typeof syncData.timerExpiresAt === "number" || syncData.timerExpiresAt === null) {
      setTimerExpiresAt(syncData.timerExpiresAt as number | null);
    }
    if (typeof syncData.isTimerRunning === "boolean") setIsTimerRunning(syncData.isTimerRunning);
    if (syncData.settings) setSettings(syncData.settings as AuctionSettings);
    if (syncData.rulePreset) setRulePresetState(syncData.rulePreset as RulePreset);
    if (syncData.watchlists) setWatchlists(syncData.watchlists as WatchlistItem[]);
    if (syncData.tradeOffers) setTradeOffers(syncData.tradeOffers as TradeOffer[]);
    if (syncData.eventLogs) setEventLogs(syncData.eventLogs as AuctionEventLog[]);
    if ("announcementOverlay" in syncData) {
      const overlay = syncData.announcementOverlay as AuctionAnnouncement | null;
      setAnnouncementOverlay(overlay?.expiresAt && overlay.expiresAt <= Date.now() ? null : overlay);
    }
    if ("rtmState" in syncData) setRtmState(syncData.rtmState as RtmState | null);
    if (syncData.messages) {
      const incoming = syncData.messages as AuctionMessage[];
      if(isSupabaseConfigured()){
        const publicMessages=incoming.filter(m=>m.channel==="spectators");
        setMessages(current=>[...current.filter(m=>m.channel==="owners"),...publicMessages]);
      }else setMessages(incoming);
    }
  }, []);

  // Broadcast function to local tabs AND global Supabase Realtime channel
  const broadcastSync = useCallback((data: Record<string, unknown>) => {
    // 1. Cross-tab on local machine
    if (broadcastChannelRef.current) {
      try {
        broadcastChannelRef.current.postMessage({
          type: "STATE_SYNC",
          payload: data,
        });
      } catch {}
    }

    // Cross-device sync uses database changes, never user-supplied public
    // Realtime broadcasts that could forge state updates.
  }, []);

  // Save shared state to LocalStorage and debounced Supabase Cloud DB
  const remoteRoom=useRef<Record<string,unknown> | null>(null);
  const submitting=useRef(false);
  const saveInFlight=useRef(0);
  const reloadShared=useRef<() => Promise<boolean>>(async()=>false);
  const reloadPrivate=useRef<(lists:boolean)=>Promise<boolean>>(async()=>true);
  const refreshAuction=async(includeWishlist=false)=>{
    if(!isSupabaseConfigured()) throw Error("Shared room unavailable. Check your connection.");
    if(submitting.current || writingList.current || saveInFlight.current || supabaseSaveTimeoutRef.current)
      throw Error("A change is still saving. Retry in a moment.");
    const [room,privateData]=await Promise.all([reloadShared.current(),includeWishlist || auctionStatus==="Live" ? reloadPrivate.current(includeWishlist) : true]);
    if(!room || !privateData)throw Error("Couldn't refresh all data. Please retry.");
  };
  const [bidPending,setBidPending]=useState(false);
  const remoteReady = useRef(false);
  const lastShared = useRef("");
  const lastReceived = useRef("");
  // Ignore countdown ticks and incoming realtime echoes. Only local changes are written.
  const fingerprint = (state: Record<string, unknown>) => JSON.stringify([
    state.settings,state.franchises,state.players,state.auctionStatus,state.currentPlayerIndex,
    state.currentBids,state.franchiseStatuses,state.tradeOffers,state.eventLogs,state.rtmState,
    state.timerExpiresAt,state.isTimerRunning,state.announcementOverlay,(state.messages as AuctionMessage[]|undefined)?.filter(m=>m.channel==="spectators")
  ]);
  const receiveRoom = useCallback((state: Record<string, unknown>) => {
    if(scoped && ((state.settings as AuctionSettings)?.id!==DEFAULT_ROOM_ID ||
       Number(state.revision)<Number(remoteRoom.current?.revision)))return;

    if(scoped && state.revision != null && state.revision === remoteRoom.current?.revision &&
        lastShared.current === lastReceived.current) return;
    remoteReady.current=true;
    remoteRoom.current=state;
    setRoomIssue("");
    const key = fingerprint(state);
    lastReceived.current = key;
    if (key === lastShared.current) return;
    if(supabaseSaveTimeoutRef.current) clearTimeout(supabaseSaveTimeoutRef.current);
    supabaseSaveTimeoutRef.current=null;
    lastShared.current = key;
    const {watchlists: privateLists, ...shared} = state;
    applySyncedState(shared);
  }, [applySyncedState]);

  // Owners submit one action immediately. Never debounce a bid with another action
  // or announce success until the server has accepted the expected lot and price.
  const submitOwnerChange = async (move:OwnerMove | {type:"chat";message:AuctionMessage}) => {
    const client=getSupabase(), snapshot=remoteRoom.current;
    const fail=(message:string)=>({success:false,message});
    if(!client || !snapshot || !authenticatedFranchiseId || role!=="team_owner" ||
       (snapshot.settings as AuctionSettings)?.id!==settings.id)
      return fail("Wait for the auction to sync and retry.");
    if(submitting.current)return fail("Your previous action is still being confirmed.");
    submitting.current=true;
    setBidPending(true);
    try {
      const update=move.type==="chat"
        ? {...snapshot,messages:[...((snapshot.messages || []) as AuctionMessage[]),move.message]}
        : ownerMove(snapshot,move);
      const {revision,...body}=update as Record<string,unknown>;
      const {error}=await client.rpc(scoped?"hd_save":"psl_save_auction_state",{
        p_room_id:DEFAULT_ROOM_ID,p_state:body,...(scoped?{expected:revision}:{})});
      if(error){
        const fresh=await fetchRemoteAuctionState();
        if(fresh && remoteRoom.current===snapshot) receiveRoom(fresh);
        return fail(error.message.includes("history") ? "A newer bid arrived. Check the latest price and try again." : error.message);
      }
      if(remoteRoom.current===snapshot){
        const fresh=scoped?await fetchRemoteAuctionState():update;
        if(fresh)receiveRoom(fresh);
      }
      if(move.type==="bid")void recordSupabaseBid(move.bid);
      return {success:true,message:"Confirmed"};
    } catch(error) {
      return fail(error instanceof Error?error.message:"Could not confirm this action.");
    } finally {
      submitting.current=false;
      setBidPending(false);
    }
  };

  const ownerAction = async (command:Record<string, unknown>) => {
    const client=getSupabase();
    if(!client) return "Connect to Supabase to save roster changes.";
    if(role!=="admin" && (role!=="team_owner" || !authenticatedFranchiseId)) return "Join an auction first.";
    const {data,error}=await client.rpc(scoped?"hd_owner":"psl_owner_action",{command:{...command,room:settings.id}});
    if(error) return role==="admin" && /Join the current auction first/.test(error.message)
      ? "The database needs the roster upgrade before hosts can manage this room." : error.message;
    const confirmed=scoped?await fetchRemoteAuctionState():data;
    if(!confirmed) return "Change submitted. Refresh to confirm before retrying.";
    receiveRoom(confirmed);
    return "";
  };

  // Countdown ticks derive from timerExpiresAt and don't change the shared room.
  const timerSnapshot = useRef(timer);
  timerSnapshot.current = timer;
  const persistState = useCallback(() => {
    if (typeof window !== "undefined" && isHydratedRef.current) {
      const stateToSave = {
        franchises,
        players,
        auctionStatus,
        currentPlayerIndex,
        currentBids,
        franchiseStatuses,
        settings,
        rulePreset,
        watchlists,
        tradeOffers,
        eventLogs,
        rtmState,
        timer:timerSnapshot.current,
        timerExpiresAt,
        isTimerRunning,
        messages,
        announcementOverlay,
      };
      if (!scoped) try {
        const localState = isSupabaseConfigured()
          ? { ...stateToSave, watchlists: [], messages: messages.filter((message) => message.channel === "spectators") }
          : stateToSave;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(localState));
      } catch {}

      // Supabase cloud persistence (debounced to prevent flooding)
      // Owners and viewers never publish snapshots. Avoid serializing the
      // entire catalogue twice per incoming bid on their devices.
      if (role !== "admin" || (scoped && (!DEFAULT_ROOM_ID || settings.id!==DEFAULT_ROOM_ID))) return;
      const key = fingerprint(stateToSave);
      if (isSupabaseConfigured() && remoteReady.current && key!==lastShared.current) {
        lastShared.current=key;
        if (supabaseSaveTimeoutRef.current) {
          clearTimeout(supabaseSaveTimeoutRef.current);
        }
        const publicState = {
          ...stateToSave,
          watchlists: [],
          messages: messages.filter((message) => message.channel === "spectators"),
        };
        const revision=remoteRoom.current?.revision as number|undefined;
        supabaseSaveTimeoutRef.current = setTimeout(() => {
          supabaseSaveTimeoutRef.current=null;
          saveInFlight.current++;
          void saveRemoteAuctionState(publicState,DEFAULT_ROOM_ID,revision).then(async ok=>{
            if(scoped && ok && lastShared.current===key && remoteRoom.current?.revision===revision){
              const fresh=await fetchRemoteAuctionState();
              if(fresh && lastShared.current===key)receiveRoom(fresh);
            }
            if(!ok && lastShared.current===key){
              const fresh=await fetchRemoteAuctionState();
              if(lastShared.current!==key)return;
              if(fresh)receiveRoom(fresh);
              setRoomIssue("The last change did not sync. Reload the room before continuing.");
            }
          }).finally(()=>{saveInFlight.current--});
        }, 90);
      }
    }
  }, [
    franchises,
    players,
    auctionStatus,
    currentPlayerIndex,
    currentBids,
    franchiseStatuses,
    settings,
    rulePreset,
    watchlists,
    tradeOffers,
    eventLogs,
    rtmState,
    timerExpiresAt,
    isTimerRunning,
    messages,
    adminUser,
    announcementOverlay,
    role,
    authenticatedFranchiseId,
  ]);

  useEffect(() => {
    persistState();
  }, [persistState]);

  // Load state from LocalStorage and SessionStorage on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      // Secure cloud mode trusts only Supabase Auth + a database role record.
      if (!isSupabaseConfigured()) {
        try {
          const sessionAuth = sessionStorage.getItem(AUTH_SESSION_KEY);
          if (sessionAuth) {
            const parsedAuth = JSON.parse(sessionAuth);
            if (parsedAuth.role) setRole(parsedAuth.role);
            if (parsedAuth.authenticatedFranchiseId !== undefined) {
              setAuthenticatedFranchiseId(parsedAuth.authenticatedFranchiseId);
            }
          } else {
            setRole("spectator");
            setAuthenticatedFranchiseId(null);
          }
        } catch {}
      } else {
        setRole("spectator");
        setAuthenticatedFranchiseId(null);
      }

      // 2. Load shared room state from LocalStorage
      const saved = scoped?null:localStorage.getItem(STORAGE_KEY);
          if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (isSupabaseConfigured()) {
            parsed.watchlists = [];
            parsed.messages = (parsed.messages || []).filter((message: AuctionMessage) => message.channel === "spectators");
          }
          if (parsed.franchises) setFranchises(parsed.franchises);
          if (parsed.players) setPlayers(parsed.players.map(applyLocalCaps));
          if (parsed.auctionStatus) setAuctionStatus(parsed.auctionStatus);
          if (typeof parsed.currentPlayerIndex === "number") setCurrentPlayerIndex(parsed.currentPlayerIndex);
          if (parsed.currentBids) setCurrentBids(parsed.currentBids);
          if (parsed.franchiseStatuses) setFranchiseStatuses(parsed.franchiseStatuses);
          if (parsed.settings) setSettings(parsed.settings);
          if (parsed.rulePreset) setRulePresetState(parsed.rulePreset);
          if (parsed.watchlists) setWatchlists(parsed.watchlists);
          if (parsed.tradeOffers) setTradeOffers(parsed.tradeOffers);
          if (parsed.eventLogs) setEventLogs(parsed.eventLogs);
          if (typeof parsed.timer === "number") setTimer(parsed.timer);
          if (typeof parsed.timerExpiresAt === "number" || parsed.timerExpiresAt === null) {
            setTimerExpiresAt(parsed.timerExpiresAt);
          }
          if (typeof parsed.isTimerRunning === "boolean") setIsTimerRunning(parsed.isTimerRunning);
          if (parsed.rtmState !== undefined) setRtmState(parsed.rtmState);
          if (parsed.announcementOverlay !== undefined) {
            const overlay = parsed.announcementOverlay;
            setAnnouncementOverlay(overlay?.expiresAt && overlay.expiresAt <= Date.now() ? null : overlay);
          }
        } catch {}
      }
      isHydratedRef.current = true;

      // 3. Check URL query parameters for instant franchise link join or spectator mode
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const requestedRole = urlParams.get("role");
        // URLs can request public spectator mode, but cannot grant owner or
        // auctioneer privileges. Those roles require the in-app join/login flow.
        if (requestedRole === "spectator") {
          setRole("spectator");
          setAuthenticatedFranchiseId(null);
          sessionStorage.setItem(
            AUTH_SESSION_KEY,
            JSON.stringify({ role: "spectator", authenticatedFranchiseId: null })
          );
        }
      } catch {}

      // 4. Initialize cross-tab BroadcastChannel
      try {
        if (!isSupabaseConfigured()) {
          const bc = new BroadcastChannel("psl_auction_sync_channel_v2");
          broadcastChannelRef.current = bc;
          bc.onmessage = (event) => {
            if (event.data?.type === "STATE_SYNC") {
              const syncData = event.data.payload;
              if (syncData) applySyncedState(syncData);
            } else if (event.data?.type === "REQUEST_SYNC") {
              try {
                const currentSaved = localStorage.getItem(STORAGE_KEY);
                if (currentSaved) bc.postMessage({ type: "STATE_SYNC", payload: JSON.parse(currentSaved) });
              } catch {}
            }
          };
          bc.postMessage({ type: "REQUEST_SYNC" });
        }
      } catch {}

      // 5. Cross-window/cross-tab Storage Event Listener
      const handleStorageEvent = (event: StorageEvent) => {
        if (isSupabaseConfigured()) return;
        if (event.key === STORAGE_KEY && event.newValue) {
          try {
            const parsed = JSON.parse(event.newValue);
            if (parsed) applySyncedState(parsed);
          } catch {}
        }
      };

      if (!isSupabaseConfigured()) window.addEventListener("storage", handleStorageEvent);

      // 6. Initialize Supabase Cloud Realtime Channel (Global Multi-Device Synchronization)
      let authVersion = 0;
      let detachRoomRefresh=()=>{};
      let authSubscription: { unsubscribe: () => void } | null = null;
      if (isSupabaseConfigured()) {
        const client = getSupabase();
        if (client) {
          const toOwnerMessage = (row: any): AuctionMessage => ({
            id: String(row.id),
            senderId: String(row.sender_id),
            senderName: String(row.sender_name),
            senderRole: row.sender_role,
            franchiseId: row.franchise_id || undefined,
            franchiseName: franchises.find((team) => team.id === row.franchise_id)?.name,
            channel: "owners",
            text: String(row.message),
            timestamp: new Date(row.created_at).getTime(),
          });
          const restoreRole = async (version: number, userId: string | null, email = "") => {
            if (version !== authVersion) return;
            reloadPrivate.current=async()=>true;
            setAuthIssue("");
            if (!userId || new URLSearchParams(window.location.search).get("role")==="spectator") {
              setAdminUser(null);
              setRole("spectator");
              setAuthenticatedFranchiseId(null);
              setWatchlists([]);
              setMessages((current) => current.filter((message) => message.channel === "spectators"));
              privateStateLoadedRef.current = false;
              if (privateChannelRef.current) privateChannelRef.current.unsubscribe();
              return;
            }
            const { data: profile, error } = scoped?await scopedProfile(client,userId):multiRoomEnabled?await originalProfile(client,userId):await client.from("psl_user_roles")
              .select("role, franchise_id, display_name")
              .eq("user_id", userId)
              .maybeSingle();
            if (version !== authVersion) return;
            if (error) {
              const {data: assigned} = await client.rpc("psl_my_role");
              if(version!==authVersion) return;
              if(assigned==="admin"){
                setRole("admin");
                setAdminUser({id:userId,email,name:email.split("@")[0],createdAt:Date.now()});
                setAuthenticatedFranchiseId(null);
                return;
              }
              setAuthIssue("Your session is active, but the team profile could not load. Retry the connection.");
              return;
            }
            if(profile?.role!=="admin") setAdminUser(null);
            if (!profile || !["admin", "team_owner"].includes(profile.role)) {
              setRole("spectator");
              setAuthenticatedFranchiseId(null);
              setWatchlists([]);
              setMessages((current) => current.filter((message) => message.channel === "spectators"));
              privateStateLoadedRef.current = false;
              if (privateChannelRef.current) privateChannelRef.current.unsubscribe();
              return;
            }
            setRole(profile.role);
            if (profile.role === "admin") {
              setAdminUser({ id: userId, name: profile.display_name || "Auctioneer", email, createdAt: Date.now() });
            }
            setAuthenticatedFranchiseId(profile.role === "team_owner" ? profile.franchise_id : null);
            let privateVersion=0;
            const loadPrivate=async(lists:boolean)=>{
              const snapshot=privateVersion;
              const listSnapshot=listVersion.current;
              const [inbox,team]=await Promise.all([
                scoped?client.from("hd_chat").select("*").eq("room_id",DEFAULT_ROOM_ID).order("created_at",{ascending:false}).limit(200)
                  :client.from("psl_auction_owner_messages").select("*").order("created_at",{ascending:false}),
                lists && profile.role==="team_owner" && profile.franchise_id
                  ? (scoped?client.from("hd_lists").select("watchlists").eq("room_id",DEFAULT_ROOM_ID)
                    :client.from("psl_private_team_state").select("watchlists")).eq("franchise_id",profile.franchise_id).maybeSingle()
                  : null,
              ]);
              if(version!==authVersion || inbox.error || team?.error)return false;
              if(snapshot!==privateVersion)return false;
              if(team && !writingList.current && listSnapshot===listVersion.current){
                setWatchlists((team.data?.watchlists as WatchlistItem[] | undefined) || []);
                setWishlistIssue("");
                privateStateLoadedRef.current=true;
              }
              const rows=(inbox.data||[]).map(toOwnerMessage).reverse();
              setMessages(current=>[...current.filter(m=>m.channel==="spectators"),...rows]);
              return true;
            };
            reloadPrivate.current=loadPrivate;
            privateStateLoadedRef.current = profile.role !== "team_owner";
            if (profile.role === "team_owner" && profile.franchise_id) {
              setFranchises((current) => current.map((team) => team.id === profile.franchise_id
                ? { ...team, isClaimed: true, ownerName: profile.display_name || team.ownerName }
                : team));
              const { data: privateData,error:listError } = await (scoped?client.from("hd_lists").select("watchlists").eq("room_id",DEFAULT_ROOM_ID)
                :client.from("psl_private_team_state").select("watchlists")).eq("franchise_id", profile.franchise_id).maybeSingle();
              if (version !== authVersion) return;
              if(!writingList.current)setWatchlists((privateData?.watchlists as WatchlistItem[] | undefined) || []);
              privateStateLoadedRef.current = !listError;
              setWishlistIssue(listError?"Wishlist unavailable. Refresh Players to retry.":"");
            }
            setAuthReady(true);
            if (privateChannelRef.current) privateChannelRef.current.unsubscribe();
            const privateChannel = client.channel(`psl_private_room_${profile.role === "team_owner" ? profile.franchise_id : "auctioneer"}`)
              .on("postgres_changes", { event: "*", schema: "public", table: scoped?"hd_chat":"psl_auction_owner_messages",
                ...(scoped?{filter:"room_id=eq."+DEFAULT_ROOM_ID}:{}) }, (payload) => {
                if(version!==authVersion)return;
                privateVersion++;
                if (payload.eventType === "INSERT" && payload.new) {
                  const added = toOwnerMessage(payload.new);
                  setMessages((current) => current.some((message) => message.id === added.id) ? current : [...current, added]);
                } else if (payload.eventType === "DELETE" && payload.old) {
                  setMessages((current) => current.filter((message) => message.id !== String(payload.old.id)));
                }
              });
            if (profile.role === "team_owner" && profile.franchise_id) {
              privateChannel.on("postgres_changes", {
                event: "*", schema: "public", table: scoped?"hd_lists":"psl_private_team_state", filter: scoped?"room_id=eq."+DEFAULT_ROOM_ID:`franchise_id=eq.${profile.franchise_id}`,
              }, (payload) => {
                if(version!==authVersion)return;
                privateVersion++;
                if (payload.new) setWatchlists((payload.new as { watchlists?: WatchlistItem[] }).watchlists || []);
              });
            }
            // Backfill after subscribing so no requests are lost between fetch and subscribe.
            privateChannel.subscribe(status=>{
              if(version===authVersion && status==="SUBSCRIBED")void loadPrivate(profile.role==="team_owner");
            });
            privateChannelRef.current = privateChannel;
          };
          const { data: authChange } = client.auth.onAuthStateChange((event, session) => {
            const version = ++authVersion;
            // Supabase may send recovery links to the configured Site URL.
            // The SDK has persisted the recovery session before this event.
            if (event === "PASSWORD_RECOVERY" && session && window.location.pathname === "/") {
              window.location.replace("/reset-password");
              return;
            }
            window.setTimeout(() => {
              restoreRole(version, session?.user.id || null, session?.user.email).catch(()=>{if(version===authVersion)setAuthIssue("Could not restore your session. Retry the connection.")}).finally(() => {
                if (version === authVersion) setAuthReady(true);
              });
            }, 0);
          });
          authSubscription = authChange.subscription;
          if(scoped && !DEFAULT_ROOM_ID){
            setRoomLoaded(true);
            setSettings(s=>({...s,deleted:true}));
            return ()=>{authVersion++;authSubscription?.unsubscribe();privateChannelRef.current?.unsubscribe();window.removeEventListener("storage",handleStorageEvent)};
          }

          // Reconcile after a suspended tab or websocket reconnect. A response
          // must never replace a newer event or a local edit made during fetch.
          let disposed=false;
          let generation=0;
          let connectedOnce=false;
          let subscribed=false;
          let polling=false;
          let lastEvent=0;
          const refreshRoom=async()=>{
            if(remoteReady.current && (saveInFlight.current || supabaseSaveTimeoutRef.current || submitting.current))return false;
            const version=++generation;
            const before=lastShared.current;
            let failed=false;
            const state=await fetchRemoteAuctionState(DEFAULT_ROOM_ID,()=>{failed=true});
            if(disposed)return false;
            if(version!==generation)return lastShared.current!==before;
            setRoomLoaded(true);
            if(lastShared.current!==before)return true;
            if(failed){
              setRoomIssue("Unable to load the shared room. Changes on this device are not syncing.");
              return false;
            }
            remoteReady.current=true;
            setRoomIssue("");
            if(state?.settings)receiveRoom(state);
            else if(scoped && !state)setSettings(s=>({...s,deleted:true}));
            return !!state?.settings;
          };
          reloadShared.current=refreshRoom;
          const refreshWhenVisible=()=>{
            if(document.hidden)soundEngine.cancelSpeech();
            if(document.visibilityState==="visible"){
              void refreshRoom();
              void reloadPrivate.current(false);
            }
          };
          document.addEventListener("visibilitychange",refreshWhenVisible);
          window.addEventListener("online",refreshWhenVisible);
          // When websockets drop, owners and viewers can still follow the room via HTTP.
          // A healthy socket can still miss a large row. Check only its version
          // during quiet periods, and download the catalogue only on a change.
          const fallback=window.setInterval(async()=>{
            if(disposed || polling || document.hidden || location.pathname!=="/auction" || submitting.current ||
              saveInFlight.current || supabaseSaveTimeoutRef.current || Date.now()-lastEvent<1600)return;
            polling=true;
            try {
              if(scoped && remoteRoom.current?.revision!=null) {
                const {data,error}=await client.from("hd_rooms").select("revision").eq("room_id",DEFAULT_ROOM_ID).maybeSingle();
                if(disposed || (!error && data && Number(data.revision)<=Number(remoteRoom.current?.revision)))return;
              } else if(subscribed && Date.now()-lastEvent<6000)return;
              lastEvent=Date.now();
              if(!disposed)await refreshRoom();
            } catch { /* The next check retries after a dropped connection. */ }
            finally {polling=false;}
          },2000);
          detachRoomRefresh=()=>{
            window.clearInterval(fallback);
            disposed=true;
            document.removeEventListener("visibilitychange",refreshWhenVisible);
            window.removeEventListener("online",refreshWhenVisible);
          };
          void refreshRoom();

          // Join realtime channel
          const channel = client.channel(scoped?"hd-live:"+DEFAULT_ROOM_ID:"psl_live_auction_channel", {
            config: { broadcast: { self: false } },
          });

          channel
            .on(
              "postgres_changes",
              {
                event: "*",
                schema: "public",
                table: scoped?"hd_rooms":"psl_auction_rooms",
                filter: `room_id=eq.${DEFAULT_ROOM_ID}`,
              },
              (payload) => {
                if(disposed)return;
                lastEvent=Date.now();
                // Large Realtime updates may arrive without the room JSON.
                if (payload.eventType === "UPDATE" && !(payload.new as { state?: unknown })?.state) {
                  void refreshRoom();
                  return;
                }
                if (payload.new && (payload.new as { state?: Record<string, unknown> }).state) {
                  generation++;
                  setRoomLoaded(true);
                  receiveRoom(scoped?roomRow(payload.new as {state:Record<string,unknown>;revision:number}):(payload.new as { state: Record<string, unknown> }).state);
                }
              }
            )
            .subscribe((status) => {
              if(disposed)return;
              subscribed=status==="SUBSCRIBED";
              setIsCloudConnected(subscribed);
              if(status==="SUBSCRIBED"){
                if(connectedOnce||remoteReady.current)void refreshRoom();
                connectedOnce=true;
              }
            });

          supabaseChannelRef.current = channel;
        } else {
          setAuthReady(true);
          setRoomLoaded(true);
          setAuthIssue("Unable to start Supabase. Check the project URL and publishable key.");
        }
      }

      return () => {
        window.removeEventListener("storage", handleStorageEvent);
        if (broadcastChannelRef.current) {
          broadcastChannelRef.current.close();
        }
        if (supabaseChannelRef.current) {
          supabaseChannelRef.current.unsubscribe();
        }
        if (privateChannelRef.current) privateChannelRef.current.unsubscribe();
        if (supabaseSaveTimeoutRef.current) {
          clearTimeout(supabaseSaveTimeoutRef.current);
        }
        authVersion++;
        detachRoomRefresh();
        authSubscription?.unsubscribe();
      };
    }
  }, []);

  // Derived current player, highest bid, and active franchise
  const currentPlayer = players[currentPlayerIndex] || null;
  const highestBid = currentBids.length > 0 ? currentBids[currentBids.length - 1] : null;
  const activeFranchise = authenticatedFranchiseId
    ? franchises.find((f) => f.id === authenticatedFranchiseId)
    : undefined;

  useEffect(() => {
    if (!currentPlayer || !["upcoming","live"].includes(currentPlayer.status)) {audioSyncRef.current={playerId:null,bidId:null};return;}
    const latestBid = currentBids[currentBids.length - 1] || null;
    if (auctionStatus !== "Live") {
      soundEngine.cancelSpeech();
      if (auctionStatus === "Ready" || auctionStatus === "Completed" || auctionStatus === "Cancelled") {
        audioSyncRef.current = { playerId: null, bidId: latestBid?.id || null };
      } else if (audioSyncRef.current.playerId !== currentPlayer.id) {
        audioSyncRef.current = { playerId: null, bidId: latestBid?.id || null };
      }
      return;
    }

    if (audioSyncRef.current.playerId !== currentPlayer.id) {
      audioSyncRef.current = { playerId: currentPlayer.id, bidId: latestBid?.id || null };
      if (!latestBid) soundEngine.announcePlayer(currentPlayer);
      return;
    }

    if (latestBid && latestBid.id !== audioSyncRef.current.bidId) {
      const isRaise = Boolean(audioSyncRef.current.bidId);
      audioSyncRef.current.bidId = latestBid.id;
      if (isRaise) soundEngine.playOutbidSound();
      else soundEngine.playBidSound();
      soundEngine.stopCall();
    }
  }, [auctionStatus, currentPlayer, currentBids, franchises]);

  useEffect(() => {
    if (!announcementOverlay) {
      soundEngine.endAnthem();
      return;
    }
    if (announcementOverlay.expiresAt && announcementOverlay.expiresAt <= Date.now()) return;
    const saleId = announcementOverlay.id || `${announcementOverlay.player.id}:${announcementOverlay.franchise?.id}:${announcementOverlay.amount}`;
    if (lastCelebratedSaleRef.current === saleId) return;
    lastCelebratedSaleRef.current = saleId;
    // Keep the winning clip clear of queued bids, closing calls and the gavel.
    if (announcementOverlay.type === "sold" && settings.playTeamAnthem !== false &&
        hasClip(announcementOverlay.franchise?.id)) {
      soundEngine.silenceForAnthem(announcementOverlay.expiresAt ?? Date.now()+6000);
      return;
    }
    soundEngine.cancelSpeech();
    soundEngine.playGavelHammerSound();
  }, [announcementOverlay,settings.playTeamAnthem,settings.openingDelaySeconds]);

  const loginWithAccount = async (email: string, password: string, expectedRole: "admin" | "team_owner") => {
    const client = getSupabase();
    if (!client) return { success: false, message: "Secure accounts require Supabase to be configured." };
    const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) return { success: false, message: error?.message || "Sign-in failed." };
    const { data: profile, error: profileError } = scoped?await scopedProfile(client,data.user.id):multiRoomEnabled?await originalProfile(client,data.user.id):await client
      .from("psl_user_roles")
      .select("role, franchise_id, display_name")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if(profileError){
      const {data:assigned}=await client.rpc("psl_my_role");
      if(assigned==="admin" && expectedRole==="admin")return {success:true,message:"Signed in."};
      return {success:false,message:"Could not load account permissions. Retry the connection."};
    }
    if (!profile) {
      if (expectedRole === "team_owner" || data.user.user_metadata?.account_type === "team_owner") {
        setRole("spectator");
        setAuthenticatedFranchiseId(null);
        return { success: false, message: "Account signed in. Use the one-time franchise invitation to finish owner setup." };
      }
      const { error: activationError } = await client.rpc("psl_activate_confirmed_auctioneer", {
        p_display_name: String(data.user.user_metadata?.display_name || "Auctioneer"),
      });
      if (!activationError) {
        setRole("admin");
        setAuthenticatedFranchiseId(null);
        setAdminUser({
          id: data.user.id,
          email: data.user.email || email.trim(),
          name: String(data.user.user_metadata?.display_name || "Auctioneer"),
          createdAt: Date.now(),
        });
        return { success: true, message: "Auctioneer access activated. Welcome to the control room." };
      }
      await client.auth.signOut();
      return { success: false, message: activationError.message || "Auctioneer activation failed." };
    }
    if (expectedRole==="team_owner" && profile.role !== "team_owner") {
      return { success: false, message: "This account is not assigned to that role. Ask the auctioneer to check your access." };
    }
    setRole(profile.role);
    if (profile.role === "admin") {
      setAdminUser({ id: data.user.id, name: profile.display_name || "Auctioneer", email: data.user.email || email, createdAt: Date.now() });
    }
    const franchiseId = profile.role === "team_owner" ? profile.franchise_id : null;
    setAuthenticatedFranchiseId(franchiseId);
    if (franchiseId) {
      setFranchises((current) => current.map((team) => team.id === franchiseId
        ? { ...team, isClaimed: true, ownerName: profile.display_name || team.ownerName }
        : team));
    }
    return { success: true, message: profile.role === "admin" ? "Auctioneer signed in." : `Signed in for ${franchiseId?.toUpperCase()}.` };
  };

  const registerTeamOwner = async (email: string, password: string, name: string, inviteCode: string, expectedFranchiseId: string) => {
    const client = getSupabase();
    if (!client) return { success: false, message: "Secure team registration requires Supabase to be configured." };
    if (password.length < 10) return { success: false, message: "Use a password with at least 10 characters." };
    const { data: sessionData } = await client.auth.getSession();
    if (sessionData.session && sessionData.session.user.email?.toLowerCase() !== email.trim().toLowerCase()) {
      return { success: false, message: "Sign in with the same email address used for this owner account." };
    }
    if (!sessionData.session) {
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin + "/join",
          data: { display_name: name.trim(), account_type: "team_owner" },
        },
      });
      if (error || !data.user) return { success: false, message: error?.message || "Account creation failed." };
      if (data.session) sendWelcome(data.session.access_token);
      if (!data.session) return { success: false, message: "Confirm your email, then reopen your invitation and sign in to claim your team." };
    }
    const { data: franchiseId, error: claimError } = scoped ? await client.rpc("hd_private",{r:DEFAULT_ROOM_ID,op:"claim",
      payload:{team:expectedFranchiseId,code:inviteCode.trim(),name:name.trim()}}) : await client.rpc("psl_claim_franchise", {
      p_code: inviteCode.trim().toUpperCase(),
      p_display_name: name.trim(),
      p_franchise_id: expectedFranchiseId,
    });
    if (claimError || !franchiseId) {
      return { success: false, message: claimError?.message || "This invitation could not be claimed." };
    }
    setRole("team_owner");
    setAuthenticatedFranchiseId(franchiseId);
    privateStateLoadedRef.current = true;
    setWatchlists([]);
    setFranchises((current) => current.map((team) => team.id === franchiseId
      ? { ...team, isClaimed: true, ownerName: name.trim() }
      : team));
    await client.auth.refreshSession();
    return { success: true, message: `Your account is now linked to ${franchiseId.toUpperCase()}.` };
  };

  const issueFranchiseInvite = async (franchiseId: string) => {
    const client = getSupabase();
    if (!client) return { success: false, message: "Configure Supabase to issue secure invitations." };
    const { data, error } = scoped?await client.rpc("hd_private",{r:DEFAULT_ROOM_ID,op:"issue",payload:{team:franchiseId}}):await client.rpc("psl_issue_franchise_invite", {
      p_franchise_id: franchiseId,
      p_hours: 72,
    });
    if (error || !data) return { success: false, message: error?.message || "Could not create invitation." };
    return { success: true, code: String(data), message: "One-time invite created. Copy it now; it will not be shown again." };
  };

  // Helper to add event log
  const addLog = (
    type: AuctionEventLog["type"],
    description: string,
    extra?: Partial<AuctionEventLog>
  ) => {
    const newLog: AuctionEventLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
      type,
      description,
      ...extra,
    };
    setEventLogs((prev) => [newLog, ...prev.slice().sort((a,b)=>b.timestamp-a.timestamp).slice(0, 199)]);
  };

  // --- Authentication Handlers (Isolated to current tab session) ---
  const loginAsAdmin = (_password: string) => {
    return { success: false, message: "Auctioneer access requires a provisioned Supabase account. Configure Supabase to enable it." };
  };

  function sendWelcome(token: string) {
    // Account creation should still succeed when delivery is temporarily unavailable.
    void fetch("/api/welcome", {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      keepalive: true,
    }).then(response => {
      if (!response.ok) console.warn("Welcome email delivery failed.");
    }).catch(() => console.warn("Welcome email service unavailable."));
  }

  const signupAdmin = async (email: string, password: string, name: string, whatsapp?: string) => {
    const client = getSupabase();
    if (!client) return { success: false, message: "Configure Supabase before creating an auctioneer account." };
    if (password.length < 10) return { success: false, message: "Use a password with at least 10 characters." };
    if (name.trim().length < 2) return { success: false, message: "Enter your name." };

    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: window.location.origin + "/", data: { display_name: name.trim(), account_type: "auctioneer", whatsapp: whatsapp?.trim() || null } },
    });
    if (error || !data.user) return { success: false, message: error?.message || "Account creation failed." };

    if (data.session) sendWelcome(data.session.access_token);
    return data.session ? {success:true,message:"Account created. You are signed in."}
      : {success:true,message:"Check your email to confirm your account, then sign in."};
  };

  const sendPasswordReset = async (email: string) => {
    const client = getSupabase();
    if (!client) return { success: false, message: "Password recovery requires Supabase to be configured." };
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return { success: false, message: error.message };
    sessionStorage.setItem("recoveryEmail", email.trim());
    window.location.assign("/reset-password?otp=1");
    return { success: true, message: "If this email has an account, a reset code is on its way." };
  };

  const claimFranchise = (franchiseId: string, ownerName: string) => {
    if (isSupabaseConfigured()) {
      return { success: false, message: "Use a one-time franchise invitation to create a secure owner account." };
    }
    const f = franchises.find((t) => t.id === franchiseId);
    if (!f) return { success: false, message: "Franchise not found." };
    if (f.isClaimed && f.ownerName && f.ownerName.toLowerCase() !== ownerName.toLowerCase()) {
      return { success: false, message: `${f.name} is already claimed by ${f.ownerName}!` };
    }

    const updatedFranchises = franchises.map((team) =>
      team.id === franchiseId
        ? {
            ...team,
            isClaimed: true,
            ownerName: ownerName.trim() || team.ownerName,
            claimedByUserId: `user-${ownerName.toLowerCase().replace(/\s+/g, "_")}`,
          }
        : team
    );

    setFranchises(updatedFranchises);
    setRole("team_owner");
    setAuthenticatedFranchiseId(franchiseId);

    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem(
          AUTH_SESSION_KEY,
          JSON.stringify({ role: "team_owner", authenticatedFranchiseId: franchiseId, ownerName })
        );
      } catch {}
    }

    broadcastSync({ franchises: updatedFranchises });
    addLog("admin", `${ownerName} claimed ownership of ${f.name}.`);
    return { success: true, message: `Successfully claimed ${f.name} as ${ownerName}!` };
  };

  const releaseFranchise = (franchiseId: string) => {
    const updatedFranchises = franchises.map((team) =>
      team.id === franchiseId
        ? { ...team, isClaimed: false, ownerName: "" }
        : team
    );
    setFranchises(updatedFranchises);
    broadcastSync({ franchises: updatedFranchises });
  };

  const sendMessage = async (channel: "owners" | "spectators", text: string) => {
    if (!text.trim()) return false;
    if (isSupabaseConfigured() && role === "spectator") return false;
    // Spectators can only post to the public stream, even if a stale UI state
    // or a direct caller asks for the owners channel.
    const allowedChannel = role === "spectator" ? "spectators" : channel;
    const currentTeam = franchises.find((f) => f.id === authenticatedFranchiseId);
    if (isSupabaseConfigured() && allowedChannel === "owners") {
      if (role !== "admin" && role !== "team_owner") return false;
      const client = getSupabase();
      if (!client) return false;
      return await (scoped?client.rpc("hd_private",{r:DEFAULT_ROOM_ID,op:"chat",payload:{text:text.trim()}})
        :client.rpc("psl_post_owner_message", { p_message: text.trim() })).then(({ data, error }) => {
        if (error || !data) return false;
        const row = data as { id: string; sender_id: string; sender_role: "admin" | "team_owner"; franchise_id: string | null; sender_name: string; message: string; created_at: string };
        const added: AuctionMessage = {
          id: row.id,
          senderId: row.sender_id,
          senderName: row.sender_name,
          senderRole: row.sender_role,
          franchiseId: row.franchise_id || undefined,
          franchiseName: franchises.find((team) => team.id === row.franchise_id)?.name,
          channel: "owners",
          text: row.message,
          timestamp: new Date(row.created_at).getTime(),
        };
        setMessages((current) => current.some((message) => message.id === added.id) ? current : [...current, added]);
        return true;
      });
    }
    const newMsg: AuctionMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      senderId: role === "admin" ? "admin" : (currentTeam?.id || "spectator"),
      senderName: role === "admin" ? (adminUser?.name || "Auctioneer") : (currentTeam?.ownerName || "Fan / Spectator"),
      senderRole: role,
      franchiseId: currentTeam?.id,
      franchiseName: currentTeam?.name,
      channel: allowedChannel,
      text: text.trim(),
      timestamp: Date.now(),
    };
    if (role==="team_owner" && isSupabaseConfigured()) {
      return (await submitOwnerChange({type:"chat",message:newMsg})).success;
    }
    const updatedMessages = [...messages, newMsg];
    setMessages(updatedMessages);
    broadcastSync({ messages: updatedMessages });
    return true;
  };

  const deleteMessage = (messageId: string) => {
    if (isSupabaseConfigured()) {
      if (role !== "admin") return;
      const target = messages.find((message) => message.id === messageId);
      const client = getSupabase();
      if (target?.channel === "owners") {
        if (client) void (scoped?client.rpc("hd_private",{r:DEFAULT_ROOM_ID,op:"remove",payload:{id:messageId}}):client.rpc("psl_delete_owner_message", { p_message_id: messageId }));
      } else {
        const updatedMessages = messages.filter((message) => message.id !== messageId);
        setMessages(updatedMessages);
      }
      return;
    }
    const updatedMessages = messages.filter((m) => m.id !== messageId);
    setMessages(updatedMessages);
    broadcastSync({ messages: updatedMessages });
  };

  const addNewPlayerDuringAuction = (newPlayerData: Partial<Player>) => {
    const id = `p-live-${Date.now()}`;
    const newPlayer: Player = {
      id,
      name: newPlayerData.name || "Custom Player",
      photoUrl: newPlayerData.photoUrl || "https://images.icc-cricket.com/image/upload/t_player-headshot-portrait-lg-webp/prd/assets/players/generic/colored/69957.png",
      nationality: newPlayerData.nationality || "Pakistan",
      isOverseas: Boolean(newPlayerData.isOverseas),
      age: newPlayerData.age || 25,
      battingStyle: newPlayerData.battingStyle || "Right-hand bat",
      bowlingStyle: newPlayerData.bowlingStyle || "Right-arm medium",
      primaryRole: newPlayerData.primaryRole || "All-Rounder",
      category: newPlayerData.category || "Silver",
      basePrice: newPlayerData.basePrice || 7000000,
      currentPrice: newPlayerData.basePrice || 7000000,
      status: "upcoming",
      auctionRound: 1,
      stats: newPlayerData.stats || {
        matches: 20,
        runs: 350,
        battingAverage: 25.0,
        strikeRate: 130.0,
        wickets: 15,
        economyRate: 8.2,
      },
      hasPlayedPSL: true,
      statsType: "T20",
      cricinfoUrl: `https://www.espncricinfo.com/cricketers/${(newPlayerData.name || "").toLowerCase().replace(/\s+/g, "-")}`,
    };

    const updatedPlayers = [...players, newPlayer];
    setPlayers(updatedPlayers);
    broadcastSync({ players: updatedPlayers });
    addLog("admin", `Admin added new player to auction pool: ${newPlayer.name} (${newPlayer.category})`);
  };

  const loginAsTeamOwner = (_passkey: string, _roomCode?: string) => {
    return { success: false, message: "Use the owner email and password created with your one-time franchise invitation." };
  };

  const logoutToSpectator = () => {
    if(scoped)sessionStorage.removeItem("hd.room");
    setAdminUser(null);
    if (isSupabaseConfigured()) void getSupabase()?.auth.signOut();
    setRole("spectator");
    setAuthenticatedFranchiseId(null);
    setWatchlists([]);
    setMessages((current) => current.filter((message) => message.channel === "spectators"));
    privateStateLoadedRef.current = false;
    if (privateChannelRef.current) privateChannelRef.current.unsubscribe();
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem(
          AUTH_SESSION_KEY,
          JSON.stringify({ role: "spectator", authenticatedFranchiseId: null })
        );
      } catch {}
    }
  };

  const switchRoleDirectly = (newRole: UserRole, franchiseId?: string) => {
    if (isSupabaseConfigured() && newRole !== "spectator") return;
    if (isSupabaseConfigured() && newRole === "spectator") {
      logoutToSpectator();
      return;
    }
    setRole(newRole);
    const targetFranchiseId = newRole === "team_owner" ? (franchiseId || "iu") : null;
    setAuthenticatedFranchiseId(targetFranchiseId);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem(
          AUTH_SESSION_KEY,
          JSON.stringify({ role: newRole, authenticatedFranchiseId: targetFranchiseId })
        );
      } catch {}
    }
    const team = franchises.find((f) => f.id === targetFranchiseId);
    addLog("admin", `Session switched role to ${newRole}${team ? ` (${team.name})` : ""}`);
  };

  // Rule Preset Selector
  const setRulePreset = (preset: RulePreset) => {
    setRulePresetState(preset);
    let updatedSettings = { ...settings };
    if (preset === "PSL11") {
      updatedSettings = {
        ...updatedSettings,
        rulePreset: "PSL11",
        name: "PSL 11 Official Rules Mock Auction",
        totalPursePerTeam: 450000000,
        maxQualifyingPurse: 505000000,
        minSpendRequirement: 365000000,
        minSquadSize: 16,
        maxSquadSize: 20,
        minOverseasPlayingXI: 3,
        maxOverseasPlayingXI: 4,
        minUncappedU23Squad: 2,
        minUncappedU23PlayingXI: 1,
        maxRetentions: 4,
        maxDirectForeignSignings: 1,
      };
      addLog("admin", "Rule Preset changed to: PRESET A - PSL 11 Official Rules.");
    } else if (preset === "PSL12") {
      updatedSettings = {
        ...updatedSettings,
        rulePreset: "PSL12",
        name: "PSL 12 Announced Framework Mock Auction",
        totalPursePerTeam: 450000000,
        maxQualifyingPurse: 505000000,
        minSpendRequirement: 365000000,
        minSquadSize: 16,
        maxSquadSize: 20,
        maxDirectForeignSignings: 1,
      };
      addLog("admin", "Rule Preset changed to: PRESET B - PSL 12 Announced Framework.");
    }
    setSettings(updatedSettings);
    broadcastSync({ settings: updatedSettings, rulePreset: preset });
  };

  // Navigate to Next Player
  const goToNextPlayer = useCallback(() => {
    setAnnouncementOverlay(null);
    setCurrentBids([]);
    setFranchiseStatuses({});
    const duration = settings.defaultTimerSeconds || 30;
    setTimer(duration);
    setRtmState(null);

    if(settings.openingQueue || settings.autoOpenNext===false){
      const available=new Set(players.filter(p=>p.status==="upcoming" && visibleInAuction(p)).map(p=>p.id));
      const queue=(settings.openingQueue??[]).filter(id=>available.has(id));
      if(settings.autoOpenNext===false){
        setSettings(s=>({...s,openingQueue:[],openedAt:undefined,
          customQueue:Array.from(new Set([...queue,...(s.customQueue??[])])).filter(id=>available.has(id))}));
        setCurrentPlayerIndex(-1);
        setIsTimerRunning(false);
        setTimerExpiresAt(null);
        lastFinalizedIdxRef.current=null;
        return;
      }
      const idx=queue.length ? players.findIndex(p=>p.id===queue[0]) : -1;
      setSettings(s=>({...s,openingQueue:queue.slice(1),openedAt:idx>=0?Date.now():undefined}));
      setCurrentPlayerIndex(idx);
      const running=idx>=0 && auctionStatus==="Live";
      setIsTimerRunning(running);
      setTimerExpiresAt(running?Date.now()+duration*1000:null);
      lastFinalizedIdxRef.current=null;
      return;
    }
    let nextIdx = currentPlayerIndex + 1;
    while (nextIdx < players.length && (players[nextIdx].status !== "upcoming" || !visibleInAuction(players[nextIdx]))) {
      nextIdx++;
    }

    if (nextIdx < players.length) {
      setCurrentPlayerIndex(nextIdx);
      const isLive = auctionStatus === "Live";
      const expiresAt = isLive ? Date.now() + duration * 1000 : null;
      setIsTimerRunning(isLive);
      setTimerExpiresAt(expiresAt);
      lastFinalizedIdxRef.current = null;
      broadcastSync({
        currentPlayerIndex: nextIdx,
        announcementOverlay: null,
        currentBids: [],
        franchiseStatuses: {},
        timer: duration,
        timerExpiresAt: expiresAt,
        isTimerRunning: isLive,
        rtmState: null,
      });
    } else {
      setAuctionStatus("Completed");
      setIsTimerRunning(false);
      setTimerExpiresAt(null);
      addLog("admin", "Auction completed. All players processed.");
      broadcastSync({
        auctionStatus: "Completed",
        isTimerRunning: false,
        timerExpiresAt: null,
        rtmState: null,
      });
    }
  }, [currentPlayerIndex, players, auctionStatus, settings.defaultTimerSeconds, settings.openingQueue, settings.autoOpenNext, broadcastSync]);

  useEffect(()=>{
    if(scoped || role!=="admin" || auctionStatus!=="Live" || !currentPlayer || !["sold","unsold"].includes(currentPlayer.status))return;
    const timeout=setTimeout(goToNextPlayer,Math.max(0,(announcementOverlay?.expiresAt??Date.now())-Date.now()));
    return ()=>clearTimeout(timeout);
  },[role,auctionStatus,currentPlayer,announcementOverlay,goToNextPlayer]);

  // Complete a confirmed sale (direct or via RTM)
  const completePlayerSale = useCallback(
    (playerToSell: Player, soldToFranchiseId: string, soldPrice: number, isRtmSale: boolean = false) => {
      const winningTeam = franchises.find((f) => f.id === soldToFranchiseId);

      if (typeof window !== "undefined") {
        try {
          confetti({
            particleCount: 90,
            spread: 80,
            origin: { y: 0.6 },
            colors: [winningTeam?.primaryColor || "#10b981", "#fbbf24", "#ffffff"],
          });
        } catch {}
      }

      // Deduct purse, increment squad count, decrement RTM card if used
      const updatedFranchises = franchises.map((f) => {
        if (f.id === soldToFranchiseId) {
          return {
            ...f,
            remainingPurse: f.remainingPurse - soldPrice,
            squadCount: f.squadCount + 1,
            rtmCardsLeft: isRtmSale ? Math.max(0, (f.rtmCardsLeft ?? 2) - 1) : f.rtmCardsLeft,
          };
        }
        return f;
      });
      setFranchises(updatedFranchises);

      // Update player record
      const updatedPlayers = players.map((p) => {
        if (p.id === playerToSell.id) {
          return {
            ...p,
            status: "sold" as const,
            soldToFranchiseId: soldToFranchiseId,
            soldPrice: soldPrice,
            currentPrice: soldPrice,
            wasRtmUsed: Boolean(isRtmSale),
          };
        }
        return p;
      });
      setPlayers(updatedPlayers);

      addLog(
        "sold",
        `${playerToSell.name} sold to ${winningTeam?.name || soldToFranchiseId} for ${(soldPrice / 10000000).toFixed(2)} Cr${isRtmSale ? " (RTM Card Exercised)" : ""}`,
        {
          playerId: playerToSell.id,
          playerName: playerToSell.name,
          franchiseId: soldToFranchiseId,
          franchiseName: winningTeam?.name,
          amount: soldPrice,
          wasRtmUsed: Boolean(isRtmSale),
        }
      );

      setRtmState(null);
      setIsTimerRunning(false);
      setTimerExpiresAt(null);

      // Broadcast the sale celebration so every connected auction screen plays it once.
      const startedAt = Date.now();
      const saleAnnouncement = {
        id: `sale-${playerToSell.id}-${startedAt}-${Math.random().toString(36).slice(2, 7)}`,
        startedAt,
        anthemClip: settings.playTeamAnthem === false ? undefined : chooseSaleClip(soldToFranchiseId, settings.id),
        expiresAt: startedAt + saleDuration(soldToFranchiseId, settings.playTeamAnthem, settings.openingDelaySeconds),
        type: "sold",
        player: { ...playerToSell, soldPrice, soldToFranchiseId },
        franchise: winningTeam,
        amount: soldPrice,
      } as const;
      setAnnouncementOverlay(saleAnnouncement);
      broadcastSync({
        franchises: updatedFranchises,
        players: updatedPlayers,
        announcementOverlay: saleAnnouncement,
        rtmState: null,
        isTimerRunning: false,
        timerExpiresAt: null,
      });

    },
    [franchises, players, goToNextPlayer, broadcastSync, settings.id, settings.openingDelaySeconds, settings.playTeamAnthem]
  );

  // Finalize current player (Sold, Unsold, or Trigger RTM)
  const finalizePlayer = useCallback(
    (forceSold?: boolean, winningBidParam?: Bid | null) => {
      const current = players[currentPlayerIndex];
      if (role !== "admin" || auctionStatus !== "Live" || rtmState || !current || !["upcoming","live"].includes(current.status)) return;

      const finalBid = winningBidParam !== undefined ? winningBidParam : (currentBids.length > 0 ? currentBids[currentBids.length - 1] : null);
      const isSold = forceSold !== undefined ? forceSold : !!finalBid;
      if (isSold !== !!finalBid) return;
      if(scoped){
        const db=getSupabase();
        if(db)void db.rpc("hd_step",{r:DEFAULT_ROOM_ID,action:"close",player:current.id,
          deadline:timerExpiresAt,amount:finalBid?.amount??null}).then(async({error})=>{
          await reloadShared.current();
          if(error)setRoomIssue(error.message);
        });
        return;
      }

      setIsTimerRunning(false);
      setTimerExpiresAt(null);

      if (isSold && finalBid) {
        // Check RTM (Right to Match) criteria
        if (
          settings.enableRTM &&
          current.previousFranchiseId &&
          current.previousFranchiseId !== finalBid.franchiseId
        ) {
          const originalFranchise = franchises.find((f) => f.id === current.previousFranchiseId);
          if (
            originalFranchise &&
            (originalFranchise.rtmCardsLeft ?? 2) > 0 &&
            validateBid(finalBid.amount,current,originalFranchise,null,players,settings.minSquadSize,settings.maxSquadSize,settings.basePrices?.[0]?.price,settings).valid
          ) {
            const newRtm: RtmState = {
              active: true,
              playerId: current.id,
              originalFranchiseId: originalFranchise.id,
              originalFranchiseName: originalFranchise.name,
              highestBidderFranchiseId: finalBid.franchiseId,
              highestBidderFranchiseName: finalBid.franchiseName,
              initialBidAmount: finalBid.amount,
              stage: "prompt_rtm",
              expiresAt: Date.now() + 30000,
            };
            setRtmState(newRtm);
            soundEngine.playRtmAlert();
            addLog(
              "rtm",
              `RTM Available: ${originalFranchise.name} can match ${finalBid.franchiseName}'s bid of ${settings.currency || "PKR"} ${(finalBid.amount / 10000000).toFixed(2)} Cr for ${current.name}`,
              {
                playerId: current.id,
                playerName: current.name,
                franchiseId: originalFranchise.id,
                franchiseName: originalFranchise.name,
                amount: finalBid.amount,
              }
            );
            broadcastSync({ rtmState: newRtm, isTimerRunning: false, timerExpiresAt: null });
            return;
          }
        }

        // Direct standard sale
        completePlayerSale(current, finalBid.franchiseId, finalBid.amount, false);
      } else {
        setAnnouncementOverlay({
          type: "unsold",
          expiresAt: Date.now() + (settings.openingDelaySeconds ?? 5)*1000,
          player: current,
        });


        const updatedPlayers = players.map((p, idx) => {
          if (idx === currentPlayerIndex) {
            return { ...p, status: "unsold" as const };
          }
          return p;
        });
        setPlayers(updatedPlayers);

        addLog("unsold", `${current.name} marked UNSOLD.`, {
          playerId: current.id,
          playerName: current.name,
        });

        broadcastSync({ players: updatedPlayers, isTimerRunning: false, timerExpiresAt: null });

      }
    },
    [role, auctionStatus, rtmState, players, currentPlayerIndex, currentBids, franchises, settings, completePlayerSale, goToNextPlayer, broadcastSync, settings.openingDelaySeconds,timerExpiresAt]
  );

  const undoLastAuctionResult = () => {
    if (role !== "admin") return { success: false, message: "Auctioneer access required." };
    if (isTimerRunning || (currentBids.length > 0 && currentPlayer?.status!=="sold") || rtmState) {
      return { success: false, message: "Pause the current lot and finish or cancel its bids before undoing." };
    }
    const lastResultIndex = eventLogs.findIndex((log) => log.type === "sold" || log.type === "unsold");
    if (lastResultIndex === -1) return { success: false, message: "There is no auction result to undo." };
    const lastResult = eventLogs[lastResultIndex];
    const targetIndex = players.findIndex((player) => player.id === lastResult.playerId);
    if (targetIndex === -1) return { success: false, message: "The player from the last result could not be found." };
    const target = players[targetIndex];
    if (lastResult.type !== target.status || (target.status==="sold" && target.soldToFranchiseId!==lastResult.franchiseId)) {
      return { success: false, message: "That player has changed since the sale; the result cannot be safely undone." };
    }

    const updatedPlayers = players.map((player) => player.id === target.id
      ? { ...player, status: "upcoming" as const, soldToFranchiseId: undefined, soldPrice: undefined, currentPrice: player.basePrice, wasRtmUsed: false }
      : player);
    const updatedFranchises = lastResult.type === "sold"
      ? franchises.map((franchise) => franchise.id === lastResult.franchiseId
        ? {
            ...franchise,
            remainingPurse: franchise.remainingPurse + (lastResult.amount || 0),
            squadCount: Math.max(0, franchise.squadCount - 1),
            rtmCardsLeft: lastResult.wasRtmUsed ? (franchise.rtmCardsLeft ?? 0) + 1 : franchise.rtmCardsLeft,
            xiSlots: franchise.xiSlots?.map(id=>id===target.id?"":id),
            playingXI: franchise.playingXI?.filter((playerId) => playerId !== target.id),
            captainId: franchise.captainId === target.id ? undefined : franchise.captainId,
            viceCaptainId: franchise.viceCaptainId === target.id ? undefined : franchise.viceCaptainId,
          }
        : franchise)
      : franchises;

    const undoLog: AuctionEventLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      type: "admin",
      playerId: target.id,
      playerName: target.name,
      franchiseId: lastResult.franchiseId,
      franchiseName: lastResult.franchiseName,
      amount: lastResult.amount,
      description: `${adminUser?.name || "Auctioneer"} reversed the ${lastResult.type} result for ${target.name}.`,
    };
    const updatedEventLogs = [undoLog, ...eventLogs.filter((_, index) => index !== lastResultIndex)].slice(0, 200);
    const duration = settings.defaultTimerSeconds || 30;

    setPlayers(updatedPlayers);
    setFranchises(updatedFranchises);
    soundEngine.cancelSpeech();
    const queueSettings = afterUndo(settings,target.id,currentPlayer);
    setSettings(queueSettings);
    setCurrentPlayerIndex(-1);
    setCurrentBids([]);
    setFranchiseStatuses({});
    setTimer(duration);
    setTimerExpiresAt(null);
    setIsTimerRunning(false);
    setRtmState(null);
    setAnnouncementOverlay(null);
    setEventLogs(updatedEventLogs);
    lastFinalizedIdxRef.current = null;
    broadcastSync({
      players: updatedPlayers,
      franchises: updatedFranchises,
      settings:queueSettings,
      announcementOverlay:null,
      currentPlayerIndex: -1,
      currentBids: [],
      franchiseStatuses: {},
      timer: duration,
      timerExpiresAt: null,
      isTimerRunning: false,
      auctionStatus,
      rtmState: null,
      eventLogs: updatedEventLogs,
    });
    return { success: true, message: `${target.name} is in the custom queue. Open manually when ready.` };
  };

  // RTM Action Handlers
  const exerciseRtm = () => {
    if (!rtmState || rtmState.stage !== "prompt_rtm") return;
    const nextState: RtmState = {
      ...rtmState,answer:undefined,
      stage: "awaiting_raise",
      expiresAt: Date.now() + 30000,
    };
    setRtmState(nextState);
    soundEngine.playRtmAlert();
    addLog(
      "rtm",
      `${rtmState.originalFranchiseName} exercised RTM for ${currentPlayer?.name}! Awaiting final price raise from ${rtmState.highestBidderFranchiseName}.`,
      {
        franchiseId: rtmState.originalFranchiseId,
        franchiseName: rtmState.originalFranchiseName,
      }
    );
    broadcastSync({ rtmState: nextState });
  };

  const declineRtmInitial = () => {
    if (!rtmState || rtmState.stage !== "prompt_rtm") return;
    addLog(
      "rtm",
      `${rtmState.originalFranchiseName} declined RTM for ${currentPlayer?.name}. Selling to ${rtmState.highestBidderFranchiseName}.`,
      {
        franchiseId: rtmState.originalFranchiseId,
        franchiseName: rtmState.originalFranchiseName,
      }
    );
    const current = players.find((p) => p.id === rtmState.playerId);
    if (current) {
      completePlayerSale(current, rtmState.highestBidderFranchiseId, rtmState.initialBidAmount, false);
    }
  };

  const submitRtmRaise = (newAmount: number): { success: boolean; message: string } => {
    if (!rtmState || rtmState.stage !== "awaiting_raise") {
      return { success: false, message: "RTM is not awaiting a revised bid." };
    }
    if (newAmount <= rtmState.initialBidAmount) {
      return {
        success: false,
        message: `Revised bid must be strictly greater than current bid of ${settings.currency || "PKR"} ${(rtmState.initialBidAmount / 10000000).toFixed(2)} Crore!`,
      };
    }

    const highestBidderTeam = franchises.find((f) => f.id === rtmState.highestBidderFranchiseId);
    if (highestBidderTeam && highestBidderTeam.remainingPurse < newAmount) {
      return {
        success: false,
        message: `${rtmState.highestBidderFranchiseName} does not have sufficient remaining purse for ${settings.currency || "PKR"} ${(newAmount / 10000000).toFixed(2)} Cr!`,
      };
    }

    const nextState: RtmState = {
      ...rtmState,answer:undefined,
      revisedBidAmount: newAmount,
      stage: "rtm_decision",
      expiresAt: Date.now() + 30000,
    };
    setRtmState(nextState);
    soundEngine.playBidSound();
    addLog(
      "rtm",
      `${rtmState.highestBidderFranchiseName} raised final bid to ${settings.currency || "PKR"} ${(newAmount / 10000000).toFixed(2)} Cr. ${rtmState.originalFranchiseName} deciding to match.`,
      {
        franchiseId: rtmState.highestBidderFranchiseId,
        franchiseName: rtmState.highestBidderFranchiseName,
        amount: newAmount,
      }
    );
    broadcastSync({ rtmState: nextState });
    return { success: true, message: `Final price raised to ${settings.currency || "PKR"} ${(newAmount / 10000000).toFixed(2)} Cr.` };
  };

  const acceptRtmFinal = () => {
    if (!rtmState || rtmState.stage !== "rtm_decision" || !rtmState.revisedBidAmount) return;
    const current = players.find((p) => p.id === rtmState.playerId);
    if (current) {
      completePlayerSale(current, rtmState.originalFranchiseId, rtmState.revisedBidAmount, true);
    }
  };

  const declineRtmFinal = () => {
    if (!rtmState || rtmState.stage !== "rtm_decision" || !rtmState.revisedBidAmount) return;
    addLog(
      "rtm",
      `${rtmState.originalFranchiseName} declined to match ${settings.currency || "PKR"} ${(rtmState.revisedBidAmount / 10000000).toFixed(2)} Cr. Sold to ${rtmState.highestBidderFranchiseName}!`,
      {
        franchiseId: rtmState.originalFranchiseId,
        franchiseName: rtmState.originalFranchiseName,
        amount: rtmState.revisedBidAmount,
      }
    );
    const current = players.find((p) => p.id === rtmState.playerId);
    if (current) {
      completePlayerSale(current, rtmState.highestBidderFranchiseId, rtmState.revisedBidAmount, false);
    }
  };

  const acceptsPrice=(teamId:string,amount:number)=>{
    const f=franchises.find(f=>f.id===teamId);
    return !!(currentPlayer && f && validateBid(amount,currentPlayer,f,null,players,settings.minSquadSize,settings.maxSquadSize,settings.basePrices?.[0]?.price,settings).valid);
  };
  const resolveRtm=(choice:RtmChoice,amount?:number)=>{
    if(!rtmState)return;
    const r=rtmState;
    if(choice==="exercise")exerciseRtm();
    else if(choice==="decline")declineRtmInitial();
    else if(choice==="pass")declineRtmFinal();
    else if(choice==="match"){
      if(acceptsPrice(r.originalFranchiseId,r.revisedBidAmount!))acceptRtmFinal();
      else declineRtmFinal();
    }else if(choice==="raise" && amount && acceptsPrice(r.highestBidderFranchiseId,amount) &&
      amount>=r.initialBidAmount+getNextMinimumIncrement(r.initialBidAmount,settings.basePrices)){
      submitRtmRaise(amount);
    }else{
      setRtmState({...r,answer:undefined,stage:"rtm_decision",revisedBidAmount:r.initialBidAmount,expiresAt:Date.now()+30000});
    }
  };
  const respondRtm=async(choice:RtmChoice,amount?:number)=>{
    if(!rtmState?.active || rtmState.answer || auctionStatus!=="Live" ||
       !rtmState.expiresAt || Date.now()>=rtmState.expiresAt)return "Decision unavailable.";
    const acting=rtmState.stage==="awaiting_raise" ? rtmState.highestBidderFranchiseId : rtmState.originalFranchiseId;
    if(role!=="team_owner" || !authenticatedFranchiseId || acting!==authenticatedFranchiseId)
      return "Only the acting franchise owner can decide.";
    if(choice==="raise" && (!amount || !Number.isSafeInteger(amount) ||
       amount<rtmState.initialBidAmount+getNextMinimumIncrement(rtmState.initialBidAmount,settings.basePrices) ||
       !acceptsPrice(rtmState.highestBidderFranchiseId,amount)))return "Check the increment and available purse.";
    if(choice==="match" && !acceptsPrice(rtmState.originalFranchiseId,rtmState.revisedBidAmount!))return "Your squad or purse cannot cover this price.";
    const client=getSupabase();
    if(!client)return "Unable to connect to the auction.";
    const {error}=scoped?await client.rpc("hd_step",{r:DEFAULT_ROOM_ID,action:choice,amount:amount??null,deadline:rtmState.expiresAt,player:rtmState.playerId})
      :await client.rpc("psl_rtm_choice",{choice,amount:amount??null,deadline:rtmState.expiresAt,player:rtmState.playerId,auction:settings.id});
    if(scoped)await reloadShared.current();
    return error?.message||"";
  };
  const goToPreviousPlayer = () => {
    if (currentPlayerIndex > 0) {
      const prevIdx = currentPlayerIndex - 1;
      const duration = settings.defaultTimerSeconds || 30;
      const isLive = auctionStatus === "Live";
      const expiresAt = isLive ? Date.now() + duration * 1000 : null;
      setCurrentBids([]);
      setFranchiseStatuses({});
      setAnnouncementOverlay(null);
      setTimer(duration);
      setTimerExpiresAt(expiresAt);
      setIsTimerRunning(isLive);
      setCurrentPlayerIndex(prevIdx);
      setRtmState(null);
      lastFinalizedIdxRef.current = null;
      broadcastSync({
        currentPlayerIndex: prevIdx,
        currentBids: [],
        franchiseStatuses: {},
        timer: duration,
        timerExpiresAt: expiresAt,
        isTimerRunning: isLive,
        rtmState: null,
      });
    }
  };

  const selectPlayerForAuction = (playerId: string) => {
    const idx = players.findIndex((p) => p.id === playerId && visibleInAuction(p));
    if (idx !== -1) {
      const duration = settings.defaultTimerSeconds || 30;
      const isLive = auctionStatus === "Live";
      const expiresAt = isLive ? Date.now() + duration * 1000 : null;
      setCurrentBids([]);
      setFranchiseStatuses({});
      setAnnouncementOverlay(null);
      setTimer(duration);
      setTimerExpiresAt(expiresAt);
      setIsTimerRunning(isLive);
      setCurrentPlayerIndex(idx);
      setRtmState(null);
      lastFinalizedIdxRef.current = null;
      broadcastSync({
        currentPlayerIndex: idx,
        currentBids: [],
        franchiseStatuses: {},
        timer: duration,
        timerExpiresAt: expiresAt,
        isTimerRunning: isLive,
        rtmState: null,
      });
    }
  };

  const lastTick = useRef({deadline:0, remaining:-1});
  useEffect(()=>{
    if(auctionStatus!=="Live" || !isTimerRunning || !highestBid || rtmState?.active || timer<=0)
      soundEngine.stopCall();
  },[auctionStatus,isTimerRunning,highestBid,rtmState?.active,timer]);
  // Master Synchronized Timer Tick (Wall-Clock Epoch Based)
  useEffect(() => {
    if (auctionStatus === "Live" && isTimerRunning) {
      const interval = setInterval(() => {
        if (!timerExpiresAt) return;
        const now = Date.now();
        const remaining = Math.max(0, Math.ceil((timerExpiresAt - now) / 1000));
        if(remaining>0 && lastTick.current.deadline===timerExpiresAt && lastTick.current.remaining===remaining)return;
        lastTick.current={deadline:timerExpiresAt,remaining};
        setTimer(remaining);

        if(highestBid && highestBid.playerId===currentPlayer?.id && !rtmState?.active && !document.hidden)
          soundEngine.callBid(highestBid.id,remaining,settings.defaultTimerSeconds);

        if (remaining <= 5 && remaining > 0) {
          soundEngine.playTickSound(true);
        } else if (remaining % 5 === 0 && remaining > 0) {
          soundEngine.playTickSound(false);
        }

        if (remaining <= 0 && role==="admin" && !scoped) {
          if (lastFinalizedIdxRef.current !== currentPlayerIndex) {
            lastFinalizedIdxRef.current = currentPlayerIndex;
            setIsTimerRunning(false);
            setTimerExpiresAt(null);
            if(settings.autoCloseBidding!==false)finalizePlayer();
          }
        }
      }, 250);

      return () => clearInterval(interval);
    }
  }, [role,auctionStatus,isTimerRunning,timerExpiresAt,currentPlayerIndex,finalizePlayer,
    settings.autoCloseBidding,settings.defaultTimerSeconds,highestBid,currentPlayer?.id,rtmState?.active]);

  // Real-time automatic skip/out rule check
  useEffect(() => {
    if (role!=="admin" || auctionStatus !== "Live" || !isTimerRunning || !currentPlayer) return;

    const currentLeadingFranchiseId = highestBid ? highestBid.franchiseId : null;
    const eligibleFranchises = franchises.filter((f) => {
      const teamSquad = players.filter((p) => p.soldToFranchiseId === f.id);
      return teamSquad.length < f.maxSquadSize;
    });

    let allOthersOut = true;
    for (const f of eligibleFranchises) {
      if (f.id === currentLeadingFranchiseId) continue;
      const status = franchiseStatuses[f.id];
      if (status !== "out") {
        allOthersOut = false;
        break;
      }
    }

    if (allOthersOut && eligibleFranchises.length > 0) {
      if (settings.autoCloseBidding!==false && settings.autoSellOnAllOut) {
        finalizePlayer();
      }
    }
  }, [franchiseStatuses, auctionStatus, isTimerRunning, highestBid, currentPlayer, franchises, players, settings.autoSellOnAllOut, settings.autoCloseBidding, finalizePlayer]);

  // Place a Bid
  const placeBid = async (franchiseIdParam?: string, customAmount?: number) => {
    if(role==="spectator" || (role==="team_owner" && franchiseIdParam && franchiseIdParam!==authenticatedFranchiseId))
      return {success:false,message:"You can only bid for your assigned team."};
    const biddingFranchiseId =
      franchiseIdParam ||
      (role === "team_owner" ? authenticatedFranchiseId : null) ||
      (role === "admin" ? franchises[0]?.id : null);

    if (!biddingFranchiseId) {
      return { success: false, message: "Spectator Mode: You are in read-only mode. Please login or select a franchise to bid." };
    }

    if (auctionStatus !== "Live") {
      return { success: false, message: "Auction is not live. Cannot place bid." };
    }
    if (!currentPlayer || currentPlayer.status !== "upcoming") {
      return { success: false, message: "No active player available for bidding." };
    }

    const franchise = franchises.find((f) => f.id === biddingFranchiseId);
    if (!franchise) {
      return { success: false, message: "Franchise not found." };
    }

    if (franchiseStatuses[biddingFranchiseId] === "out") {
      return { success: false, message: `${franchise.name} has permanently withdrawn (OUT) from this player.` };
    }

    if (highestBid && highestBid.franchiseId === biddingFranchiseId) {
      return { success: false, message: `${franchise.name} already holds the highest bid!` };
    }

    const currentAmount = highestBid ? highestBid.amount : null;
    const minIncrement = currentAmount ? getNextMinimumIncrement(currentAmount, settings.basePrices) : 0;
    const proposedAmount = customAmount !== undefined
      ? customAmount
      : currentAmount
      ? currentAmount + minIncrement
      : currentPlayer.basePrice;

    // Validate bid with official PSL rules
    const validation = validateBid(
      proposedAmount,
      currentPlayer,
      franchise,
      currentAmount,
      players,
      settings.minSquadSize,
      settings.maxSquadSize,
      settings.basePrices?.[0]?.price ?? 6000000,
      settings
    );

    if (!validation.valid) {
      return { success: false, message: validation.reason || "Bid is invalid." };
    }

    const newBid: Bid = {
      id: `bid-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      playerId: currentPlayer.id,
      franchiseId: franchise.id,
      franchiseName: franchise.name,
      amount: proposedAmount,
      timestamp: Date.now(),
    };

    // Timer expiration check: Do not allow expired bids
    const currentRemaining = timerExpiresAt ? Math.max(0, Math.ceil((timerExpiresAt - Date.now()) / 1000)) : timer;
    if (!isTimerRunning || currentRemaining <= 0 || rtmState) {
      return { success: false, message: "Countdown timer has expired for this player. No late bids allowed." };
    }

    if (role==="team_owner" && isSupabaseConfigured()) {
      return submitOwnerChange({type:"bid",bid:newBid,team:franchise.id,player:currentPlayer.id,lot:settings.openedAt,previousBid:highestBid?.id});
    }
    const newTimerVal = settings.defaultTimerSeconds || 30;
    const newExpiresAt = Date.now() + newTimerVal * 1000;

    setTimer(newTimerVal);
    setTimerExpiresAt(newExpiresAt);
    setIsTimerRunning(true);
    lastFinalizedIdxRef.current = null;

    let updatedStatuses = franchiseStatuses;
    if (franchiseStatuses[biddingFranchiseId] === "skipped") {
      updatedStatuses = { ...franchiseStatuses, [biddingFranchiseId]: "active" };
      setFranchiseStatuses(updatedStatuses);
    }

    const updatedBids = [...currentBids, newBid];
    setCurrentBids(updatedBids);

    addLog("bid", `${franchise.name} placed bid of ${settings.currency || "PKR"} ${(proposedAmount / 10000000).toFixed(2)} Cr`, {
      playerId: currentPlayer.id,
      playerName: currentPlayer.name,
      franchiseId: franchise.id,
      franchiseName: franchise.name,
      amount: proposedAmount,
    });

    if (isSupabaseConfigured()) {
      recordSupabaseBid(newBid);
    }

    broadcastSync({
      currentBids: updatedBids,
      franchiseStatuses: updatedStatuses,
      timer: newTimerVal,
      timerExpiresAt: newExpiresAt,
      isTimerRunning: true,
      currentPlayerIndex,
    });

    return { success: true, message: `Bid of ${settings.currency || "PKR"} ${(proposedAmount / 10000000).toFixed(2)} Cr accepted for ${franchise.name}!` };
  };

  const skipCurrentPlayer = (franchiseIdParam?: string) => {
    const fId = role === "team_owner" ? authenticatedFranchiseId : (franchiseIdParam || authenticatedFranchiseId);
    if (!fId) return;
    const f = franchises.find((team) => team.id === fId);
    if (!f) return;
    if(role==="team_owner" && isSupabaseConfigured()){
      if(currentPlayer) void submitOwnerChange({type:"skip",team:fId,player:currentPlayer.id,lot:settings.openedAt,previousBid:highestBid?.id})
        .then(r=>{if(!r.success)setRoomIssue(r.message)});
      return;
    }
    const updatedStatuses = { ...franchiseStatuses, [fId]: "skipped" as const };
    setFranchiseStatuses(updatedStatuses);
    addLog("skip", `${f.name} passed/skipped bidding on ${currentPlayer?.name || "current player"}.`, {
      franchiseId: fId,
      franchiseName: f.name,
    });
    broadcastSync({ franchiseStatuses: updatedStatuses });
  };

  const outCurrentPlayer = (franchiseIdParam?: string) => {
    const fId = role === "team_owner" ? authenticatedFranchiseId : (franchiseIdParam || authenticatedFranchiseId);
    if (!fId) return;
    if (highestBid && highestBid.franchiseId === fId) return;
    const f = franchises.find((team) => team.id === fId);
    if (!f) return;
    if(role==="team_owner" && isSupabaseConfigured()){
      if(currentPlayer) void submitOwnerChange({type:"out",team:fId,player:currentPlayer.id,lot:settings.openedAt,previousBid:highestBid?.id})
        .then(r=>{if(!r.success)setRoomIssue(r.message)});
      return;
    }
    const updatedStatuses = { ...franchiseStatuses, [fId]: "out" as const };
    setFranchiseStatuses(updatedStatuses);
    addLog("out", `${f.name} permanently withdrew (OUT) from ${currentPlayer?.name || "current player"}.`, {
      franchiseId: fId,
      franchiseName: f.name,
    });
    broadcastSync({ franchiseStatuses: updatedStatuses });
  };

  const toggleBotBidding = () => {
    setSettings((prev) => {
      const updated = { ...prev, botBiddingEnabled: !prev.botBiddingEnabled };
      broadcastSync({ settings: updated });
      return updated;
    });
  };

  // --- Automated Bot Bidding Engine (Only Islamabad United is manual, 7 other franchises automated) ---
  const botBiddingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (
      auctionStatus !== "Live" ||
      !isTimerRunning ||
      role!=="admin" || !settings.botBiddingEnabled ||
      rtmState?.active ||
      !currentPlayer ||
      currentPlayer.status !== "upcoming"
    ) {
      if (botBiddingTimeoutRef.current) {
        clearTimeout(botBiddingTimeoutRef.current);
        botBiddingTimeoutRef.current = null;
      }
      return;
    }

    if (!timerExpiresAt || timerExpiresAt - Date.now() <= 3000) return;

    // Pick a natural, human-like delay between 2200ms and 4800ms
    const randomDelay = Math.floor(Math.random() * 2600) + 2200;

    botBiddingTimeoutRef.current = setTimeout(() => {
      if (
        auctionStatus !== "Live" ||
        !isTimerRunning ||
        rtmState?.active ||
        !currentPlayer ||
        currentPlayer.status !== "upcoming"
      ) {
        return;
      }

      if (timerExpiresAt - Date.now() <= 3000) return;
      const manualTeamId = settings.manualFranchiseId || "iu";
      const currentLeadingFranchiseId = highestBid ? highestBid.franchiseId : null;

      // Eligible bot franchises (all except IU and current leader)
      const eligibleBots = franchises.filter((f) => {
        if (f.id === manualTeamId || f.isClaimed) return false;
        if (f.id === currentLeadingFranchiseId) return false;
        if (franchiseStatuses[f.id] === "out") return false;

        const squad = players.filter((p) => p.soldToFranchiseId === f.id);
        if (squad.length >= f.maxSquadSize) return false;

        if (currentPlayer.isOverseas) {
          const overseasSquad = squad.filter((p) => p.isOverseas);
          if (overseasSquad.length >= f.maxOverseas) return false;
        }

        const minInc = highestBid ? getNextMinimumIncrement(highestBid.amount, settings.basePrices) : 0;
        const proposed = highestBid ? highestBid.amount + minInc : currentPlayer.basePrice;
        const slotsNeeded = Math.max(0, f.minSquadSize - squad.length - 1);
        const reserveBudget = slotsNeeded * (settings.basePrices?.[0]?.price ?? 6000000);
        if (f.remainingPurse < proposed + reserveBudget) return false;

        // Realistic valuation threshold
        const maxValuationMultipliers: Record<string, number> = {
          Platinum: 2.8,
          Diamond: 2.2,
          Gold: 1.8,
          Silver: 1.5,
          Emerging: 1.4,
          Supplementary: 1.3,
        };
        const maxPrice = currentPlayer.basePrice * (maxValuationMultipliers[currentPlayer.category] || 1.8);
        if (proposed > maxPrice) return false;

        return true;
      });

      if (eligibleBots.length > 0) {
        // Probability check so bots act realistically
        const probMap: Record<string, number> = {
          Platinum: 0.85,
          Diamond: 0.75,
          Gold: 0.65,
          Silver: 0.50,
          Emerging: 0.45,
          Supplementary: 0.40,
        };
        const prob = probMap[currentPlayer.category] || 0.60;
        if (Math.random() < prob) {
          const chosenBot = eligibleBots[Math.floor(Math.random() * eligibleBots.length)];
          placeBid(chosenBot.id);
        }
      }
    }, randomDelay);

    return () => {
      if (botBiddingTimeoutRef.current) {
        clearTimeout(botBiddingTimeoutRef.current);
      }
    };
  }, [
    auctionStatus,
    isTimerRunning,
    settings.botBiddingEnabled,
    role,
    settings.manualFranchiseId,
    rtmState,
    currentPlayer,
    currentPlayerIndex,
    highestBid,
    franchises,
    franchiseStatuses,
    players,
    timerExpiresAt,
  ]);

  // Schedule once per decision, even if other room events cause a re-render.
  const resolveCurrent=useRef(resolveRtm);
  useEffect(()=>{resolveCurrent.current=resolveRtm;});
  useEffect(()=>{
    if (!rtmState?.active || auctionStatus!=="Live") return;
    const {stage,answer,expiresAt,playerId}=rtmState;
    const delay=Math.max(0,(expiresAt??0)-Date.now());
    if(scoped || role!=="admin"){
      // A connected socket can still miss the result of a large room update.
      let retry:ReturnType<typeof setTimeout>;
      let stopped=false;
      const check=async()=>{
        await reloadShared.current();
        if(!stopped)retry=setTimeout(check,3000);
      };
      retry=setTimeout(check,answer ? 900 : delay+600);
      return ()=>{stopped=true;clearTimeout(retry)};
    }
    if(answer){
      resolveCurrent.current(answer.choice,answer.amount);
      return;
    }
    let stopped=false;
    const expire=async()=>{
      // Reconcile a last-second answer before deciding on behalf of a timeout.
      if(isSupabaseConfigured()){
        const before=remoteRoom.current;
        await reloadShared.current();
        if(remoteRoom.current!==before){
          const latest=remoteRoom.current?.rtmState as RtmState|null|undefined;
          if(!latest || latest.answer || latest.stage!==stage || latest.expiresAt!==expiresAt || latest.playerId!==playerId)return;
        }
      }
      if(!stopped)resolveCurrent.current(stage==="awaiting_raise" ? "hold" : stage==="prompt_rtm" ? "decline" : "pass");
    };
    const timeout=setTimeout(expire,delay);
    return ()=>{stopped=true;clearTimeout(timeout)};
  },[role,auctionStatus,rtmState?.active,rtmState?.playerId,rtmState?.expiresAt,
    rtmState?.stage,rtmState?.answer?.choice,rtmState?.answer?.amount]);

  useEffect(()=>{
    if(scoped || role!=="admin" || !rtmState?.active || rtmState.answer || auctionStatus!=="Live")return;
    const actor=rtmState.stage==="awaiting_raise"?rtmState.highestBidderFranchiseId:rtmState.originalFranchiseId;
    if(franchises.some(f=>f.id===actor && f.isClaimed) || (rtmState.expiresAt??0)<=Date.now()+3500)return;
    // If the original franchise is a BOT (not Islamabad United), simulate bot decision within 3.5s
    const manualTeamId = settings.manualFranchiseId || "iu";
    let botRtmTimeout: NodeJS.Timeout | null = null;

    if (settings.botBiddingEnabled !== false) {
      if (rtmState.stage === "prompt_rtm" && rtmState.originalFranchiseId !== manualTeamId) {
        botRtmTimeout = setTimeout(() => {
          const originalBot = franchises.find((f) => f.id === rtmState.originalFranchiseId);
          // 65% chance bot exercises RTM if it has cards and budget
          if (
            originalBot &&
            (originalBot.rtmCardsLeft ?? 2) > 0 &&
            originalBot.remainingPurse >= rtmState.initialBidAmount &&
            Math.random() < 0.65
          ) {
            exerciseRtm();
          } else {
            declineRtmInitial();
          }
        }, 3500);
      } else if (rtmState.stage === "awaiting_raise" && rtmState.highestBidderFranchiseId !== manualTeamId) {
        // Highest bidder is a bot, raise by minimum increment within 3.5s
        botRtmTimeout = setTimeout(() => {
          const minInc = getNextMinimumIncrement(rtmState.initialBidAmount, settings.basePrices);
          submitRtmRaise(rtmState.initialBidAmount + minInc);
        }, 3500);
      } else if (rtmState.stage === "rtm_decision" && rtmState.originalFranchiseId !== manualTeamId) {
        // Bot decides to accept or decline revised price within 3.5s
        botRtmTimeout = setTimeout(() => {
          const originalBot = franchises.find((f) => f.id === rtmState.originalFranchiseId);
          const revised = rtmState.revisedBidAmount || rtmState.initialBidAmount;
          if (originalBot && originalBot.remainingPurse >= revised && Math.random() < 0.50) {
            acceptRtmFinal();
          } else {
            declineRtmFinal();
          }
        }, 3500);
      }
    }

    return () => {
      if (botRtmTimeout) clearTimeout(botRtmTimeout);
    };
  }, [
    rtmState,
    role,auctionStatus,
    settings.botBiddingEnabled,
    settings.manualFranchiseId,
    franchises,
    declineRtmInitial,
    declineRtmFinal,
    exerciseRtm,
    submitRtmRaise,
    acceptRtmFinal,
  ]);

  const shuffleUpcomingPlayers = () => {
    const upcoming = players.filter((p) => p.status === "upcoming");
    for (let i = upcoming.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
    }
    let uIdx = 0;
    const updatedPlayers = players.map((p) => (p.status === "upcoming" ? upcoming[uIdx++] : p));
    setPlayers(updatedPlayers);
    addLog("admin", "Upcoming player pool order randomized (Pot Draw Order).");
    broadcastSync({ players: updatedPlayers });
  };

  const reEnterUnsoldPlayers = (selectedPlayerIds?: string[], discountPercent: number = 0) => {
    const updatedPlayers = players.map((p) => {
      const shouldReEnter =
        p.status === "unsold" && visibleInAuction(p) &&
        (!selectedPlayerIds || selectedPlayerIds.length === 0 || selectedPlayerIds.includes(p.id));

      if (shouldReEnter) {
        const discountFactor = Math.max(0.5, 1 - discountPercent / 100);
        const newPrice = Math.round(p.basePrice * discountFactor);
        return {
          ...p,
          status: "upcoming" as const,
          auctionRound: (p.auctionRound || 1) + 1,
          basePrice: newPrice,
          currentPrice: newPrice,
        };
      }
      return p;
    });

    const newIdx = updatedPlayers.findIndex((p) => p.status === "upcoming" && visibleInAuction(p));
    if(newIdx<0)return;
    const duration = settings.defaultTimerSeconds || 30;
    const expiresAt = Date.now() + duration * 1000;

    setPlayers(updatedPlayers);
    setCurrentPlayerIndex(newIdx);
    setCurrentBids([]);
    setFranchiseStatuses({});
    setTimer(duration);
    setTimerExpiresAt(expiresAt);
    setAuctionStatus("Live");
    setIsTimerRunning(true);
    lastFinalizedIdxRef.current = null;

    const count = selectedPlayerIds && selectedPlayerIds.length > 0 ? selectedPlayerIds.length : "all";
    addLog("round2", `Accelerated Auction Round started for ${count} unsold players with ${discountPercent}% price adjustment.`);

    broadcastSync({
      players: updatedPlayers,
      currentPlayerIndex: newIdx,
      currentBids: [],
      franchiseStatuses: {},
      timer: duration,
      timerExpiresAt: expiresAt,
      auctionStatus: "Live",
      isTimerRunning: true,
      rtmState: null,
    });
  };

  const setOpeningQueue = (ids:string[]) => {
    if(role !== "admin" || auctionStatus==="Completed") return;
    const available = new Set(players.filter(p=>p.status==="upcoming" && visibleInAuction(p) && (p!==currentPlayer || !["Live","Paused"].includes(auctionStatus))).map(p=>p.id));
    const queued = Array.from(new Set(ids)).filter(id=>available.has(id));
    const active = currentPlayer && ["Live","Paused"].includes(auctionStatus);
    setSettings(s=>active ? {...s,openingQueue:queued} : {...s,customQueue:queued});
  };

  const openRun = (ids:string[]) => {
    const activeLot = currentPlayer && ["upcoming", "live"].includes(currentPlayer.status);
    if(role!=="admin"||auctionStatus!=="Live"||activeLot || !ids.length)return;
    const first=players.findIndex(p=>p.id===ids[0] && visibleInAuction(p) && ["upcoming","unsold"].includes(p.status));
    if(first<0)return;
    const eligible = new Set(players.filter(p=>visibleInAuction(p) && ["upcoming","unsold"].includes(p.status)).map(p=>p.id));
    const run = new Set(ids.filter(id=>eligible.has(id)));
    if(players[first].status==="unsold")
      setPlayers(players.map(p=>run.has(p.id)&&p.status==="unsold"?{...p,status:"upcoming",currentPrice:p.basePrice}:p));
    setSettings(s=>({...s,openingQueue:Array.from(run).slice(1),openedAt:Date.now(),customQueue:s.customQueue?.filter(id=>!run.has(id)) ?? []}));
    selectPlayerForAuction(ids[0]);
  };

  const stopAutoRun = async (): Promise<string> => {
    if (role !== "admin" || !["Live","Paused"].includes(auctionStatus) || !currentPlayer ||
        settings.autoOpenNext === false || !settings.openingQueue?.length)
      return "There is no automatic queue running.";
    if (rtmState?.active) return "Wait for the RTM decision, then stop the queue.";
    // An empty array makes both clocks hold after the current result. Keep the
    // current lot's opening time, bids, deadline and automatic closing intact.
    const hold = (s: AuctionSettings): AuctionSettings => ({
      ...s, openingQueue: [],
      customQueue: Array.from(new Set([...(s.openingQueue ?? []), ...(s.customQueue ?? [])]))
        .filter(id => id !== currentPlayer.id),
    });
    const description = "Automatic openings stopped. Remaining players moved to the custom queue.";
    if (!scoped) {
      setSettings(hold);
      addLog("admin", description);
      return "";
    }
    if (submitting.current || saveInFlight.current || supabaseSaveTimeoutRef.current)
      return "The room is still saving. Try Stop auto again in a moment.";
    // Send before the next clock tick. If a bid wins the revision race,
    // reapply only the queue change to the new bid, never a new lot.
    submitting.current = true;
    try {
      let snapshot = remoteRoom.current;
      for (let attempt = 0; snapshot && attempt < 2; attempt++) {
        const { revision, ...state } = snapshot;
        const cfg = state.settings as AuctionSettings;
        const lot = (state.players as Player[])[Number(state.currentPlayerIndex)];
        if (cfg.id !== settings.id || lot?.id !== currentPlayer.id ||
            cfg.openedAt !== settings.openedAt || !["Live","Paused"].includes(String(state.auctionStatus)) ||
            (state.rtmState as {active?:boolean} | null)?.active ||
            JSON.stringify(cfg.openingQueue) !== JSON.stringify(settings.openingQueue))
          return "The room changed. Check the current queue before stopping.";
        const timestamp = Date.now();
        const eventLogs = [{id: "stop-" + timestamp, timestamp, type:"admin", description},
          ...((state.eventLogs as AuctionEventLog[]) ?? []).slice(0,199)];
        const ok = await saveRemoteAuctionState({...state, settings:hold(cfg), eventLogs},
          DEFAULT_ROOM_ID, Number(revision));
        const fresh = await fetchRemoteAuctionState();
        if (fresh) receiveRoom(fresh);
        if (ok) return "";
        if (!fresh || fresh.revision === revision) break;
        snapshot = fresh;
      }
      return "Could not confirm the stop. Refresh the room and retry.";
    } finally {
      submitting.current = false;
    }
  };

  const startAuction = (waitForOpening=false) => {
    if(tradeOffers.some(t=>t.status==="pending"))return;
    if(role!=="admin"||["Live","Paused"].includes(auctionStatus))return;
    if(waitForOpening){
      setAuctionStatus("Live");
      setSettings(s=>({...s,openingQueue:[],openedAt:undefined}));
      setCurrentPlayerIndex(-1);
      setCurrentBids([]);setIsTimerRunning(false);setTimerExpiresAt(null);
      addLog("start","The auction has started.");
      return;
    }
    if (!players.some(player => visibleInAuction(player) && (player.status === "upcoming" || player.status === "live"))) return;
    let currentPool = players;
    if (settings.playerOccurrenceOrder === "random") {
      const upcoming = players.filter((p) => p.status === "upcoming");
      for (let i = upcoming.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
      }
      let uIdx = 0;
      currentPool = players.map((p) => (p.status === "upcoming" ? upcoming[uIdx++] : p));
      setPlayers(currentPool);
    }
    const canStart = (player:Player) => !!player && visibleInAuction(player) && ["live","upcoming"].includes(player.status);
    const openingIndex = canStart(currentPool[currentPlayerIndex])
      ? currentPlayerIndex : currentPool.findIndex(canStart);
    setCurrentPlayerIndex(openingIndex);
    const duration = settings.defaultTimerSeconds || 30;
    const expiresAt = Date.now() + duration * 1000;
    setAuctionStatus("Live");
    setIsTimerRunning(true);
    setTimer(duration);
    setTimerExpiresAt(expiresAt);
    lastFinalizedIdxRef.current = null;
    addLog("start", "Live Player Auction started!");

    broadcastSync({
      players: currentPool,
      auctionStatus: "Live",
      isTimerRunning: true,
      timer: duration,
      timerExpiresAt: expiresAt,
      currentPlayerIndex: openingIndex,
      currentBids: [],
      franchiseStatuses: {},
      rtmState: null,
    });
  };

  const pauseAuction = () => {
    if(role!=="admin" || auctionStatus!=="Live" || rtmState?.active)return;
    const remaining=isTimerRunning && timerExpiresAt
      ? Math.max(0,Math.ceil((timerExpiresAt-Date.now())/1000)) : 0;
    setTimer(remaining);
    setAuctionStatus("Paused");
    setIsTimerRunning(false);
    setTimerExpiresAt(null);
    addLog("pause", "Auction paused by administrator.");
    broadcastSync({
      auctionStatus: "Paused",
      isTimerRunning: false,
      timerExpiresAt: null,
      timer:remaining,
    });
  };

  const resumeAuction = () => {
    if(role!=="admin" || auctionStatus!=="Paused")return;
    if(!currentPlayer || currentPlayer.status !== "upcoming" || rtmState || timer<=0){
      setAuctionStatus("Live");
      addLog("resume","Auction resumed.");
      broadcastSync({ auctionStatus: "Live" });
      return;
    }
    const duration = timer > 0 ? timer : settings.defaultTimerSeconds || 30;
    const expiresAt = Date.now() + duration * 1000;
    setAuctionStatus("Live");
    setIsTimerRunning(true);
    setTimer(duration);
    setTimerExpiresAt(expiresAt);
    lastFinalizedIdxRef.current = null;
    addLog("resume", "Auction resumed.");
    broadcastSync({
      auctionStatus: "Live",
      isTimerRunning: true,
      timerExpiresAt: expiresAt,
      timer: duration,
    });
  };

  const reopenBidding = () => {
    if (
      role !== "admin" ||
      auctionStatus !== "Live" ||
      isTimerRunning ||
      !currentPlayer ||
      !["upcoming", "live"].includes(currentPlayer.status) ||
      rtmState
    ) return;
    const duration = settings.defaultTimerSeconds || 30;
    const expiresAt = Date.now() + duration * 1000;
    setTimer(duration);
    setTimerExpiresAt(expiresAt);
    setIsTimerRunning(true);
    lastFinalizedIdxRef.current = null;
    addLog("resume", `Bidding reopened for ${currentPlayer.name}.`);
    broadcastSync({
      isTimerRunning: true,
      timerExpiresAt: expiresAt,
      timer: duration,
    });
  };

  const startRoundTwo = () => {
    const unsoldPlayers = players.filter((p) => p.status === "unsold" && visibleInAuction(p));
    if (unsoldPlayers.length === 0) return;

    const updatedPlayers = players.map((p) => {
      if (p.status === "unsold" && visibleInAuction(p)) {
        return {
          ...p,
          status: "upcoming" as const,
          auctionRound: 2,
          basePrice: Math.round(p.basePrice * 0.8),
          currentPrice: Math.round(p.basePrice * 0.8),
        };
      }
      return p;
    });

    const firstUnsoldIdx = updatedPlayers.findIndex((p) => p.status === "upcoming" && visibleInAuction(p));
    const targetIdx = firstUnsoldIdx !== -1 ? firstUnsoldIdx : 0;
    const duration = settings.defaultTimerSeconds || 30;
    const expiresAt = Date.now() + duration * 1000;

    setPlayers(updatedPlayers);
    setCurrentPlayerIndex(targetIdx);
    setCurrentBids([]);
    setFranchiseStatuses({});
    setTimer(duration);
    setTimerExpiresAt(expiresAt);
    setAuctionStatus("Live");
    setIsTimerRunning(true);
    lastFinalizedIdxRef.current = null;

    addLog("round2", "Second Auction Round initiated for Unsold Players!");

    broadcastSync({
      players: updatedPlayers,
      currentPlayerIndex: targetIdx,
      currentBids: [],
      franchiseStatuses: {},
      timer: duration,
      timerExpiresAt: expiresAt,
      auctionStatus: "Live",
      isTimerRunning: true,
      rtmState: null,
    });
  };

  const resetAuction = () => {
    setFranchises(INITIAL_FRANCHISES);
    setPlayers(INITIAL_PLAYERS);
    setCurrentPlayerIndex(0);
    setCurrentBids([]);
    setFranchiseStatuses({});
    setTimer(DEFAULT_SETTINGS.defaultTimerSeconds);
    setTimerExpiresAt(null);
    setIsTimerRunning(false);
    setAuctionStatus("Ready");
    setEventLogs([]);
    setTradeOffers([]);
    setWatchlists([]);
    setRtmState(null);
    lastFinalizedIdxRef.current = null;
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }
    broadcastSync({
      franchises: INITIAL_FRANCHISES,
      players: INITIAL_PLAYERS,
      currentPlayerIndex: 0,
      currentBids: [],
      franchiseStatuses: {},
      timer: DEFAULT_SETTINGS.defaultTimerSeconds,
      timerExpiresAt: null,
      isTimerRunning: false,
      auctionStatus: "Ready",
      eventLogs: [],
      tradeOffers: [],
      watchlists: [],
      rtmState: null,
    });
  };

  const addPlayer = (newPlayer: Partial<Player>) => {
    const id = `p-${Date.now()}`;
    const p: Player = {
      id,
      name: newPlayer.name || "Unknown Player",
      photoUrl: newPlayer.photoUrl || "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=400",
      nationality: newPlayer.nationality || "Pakistan",
      isOverseas: !!newPlayer.isOverseas,
      age: newPlayer.age || 25,
      battingStyle: newPlayer.battingStyle || "Right-hand bat",
      bowlingStyle: newPlayer.bowlingStyle || "Right-arm medium",
      primaryRole: newPlayer.primaryRole || "Batter",
      category: newPlayer.category || "Gold",
      basePrice: newPlayer.basePrice || 11000000,
      currentPrice: newPlayer.basePrice || 11000000,
      status: "upcoming",
      auctionRound: 1,
      isUnder23: newPlayer.isUnder23 || (newPlayer.age ? newPlayer.age <= 23 : false),
      isUncapped: newPlayer.isUncapped || false,
      stats: newPlayer.stats,
    };
    const updatedPlayers = [...players, p];
    setPlayers(updatedPlayers);
    addLog("admin", `New player added: ${p.name} (${p.category})`);
    broadcastSync({ players: updatedPlayers });
  };

  const importPlayersList = (newPlayers: Player[]) => {
    const updatedPlayers = [...players, ...newPlayers];
    setPlayers(updatedPlayers);
    addLog("admin", `Successfully imported ${newPlayers.length} players into auction database.`);
    broadcastSync({ players: updatedPlayers });
  };

  const retainPlayer = (franchiseId: string, playerId: string, price: number) => {
    if (isSupabaseConfigured() || role !== "team_owner" || franchiseId!==authenticatedFranchiseId || settings.signingsLocked || auctionStatus!=="Ready") return;
    const franchise = franchises.find((f) => f.id === franchiseId);
    const player = players.find((p) => p.id === playerId);
    if (!franchise || !player) return;

    const updatedPlayers = players.map((p) =>
      p.id === playerId
        ? { ...p, status: "retained" as const, isRetained: true, soldToFranchiseId: franchiseId, soldPrice: price, currentPrice: price }
        : p
    );

    const updatedFranchises = franchises.map((f) =>
      f.id === franchiseId
        ? {
            ...f,
            remainingPurse: f.remainingPurse - price,
            squadCount: f.squadCount + 1,
          }
        : f
    );

    setPlayers(updatedPlayers);
    setFranchises(updatedFranchises);

    addLog("retention", `${franchise.name} retained ${player.name} for ${(price / 10000000).toFixed(2)} Cr`, {
      franchiseId,
      franchiseName: franchise.name,
      playerId,
      playerName: player.name,
      amount: price,
    });

    broadcastSync({ players: updatedPlayers, franchises: updatedFranchises });
  };

  const directSignPlayer = (franchiseId: string, playerId: string, price: number) => {
    if (isSupabaseConfigured() || role !== "team_owner" || franchiseId!==authenticatedFranchiseId || settings.signingsLocked || auctionStatus!=="Ready") return;
    const franchise = franchises.find((f) => f.id === franchiseId);
    const player = players.find((p) => p.id === playerId);
    if (!franchise || !player) return;

    const updatedPlayers = players.map((p) =>
      p.id === playerId
        ? { ...p, status: "direct_signing" as const, isDirectSigning: true, soldToFranchiseId: franchiseId, soldPrice: price, currentPrice: price }
        : p
    );

    const updatedFranchises = franchises.map((f) =>
      f.id === franchiseId
        ? {
            ...f,
            remainingPurse: f.remainingPurse - price,
            squadCount: f.squadCount + 1,
          }
        : f
    );

    setPlayers(updatedPlayers);
    setFranchises(updatedFranchises);

    addLog("retention", `${franchise.name} directly signed ${player.name} for ${(price / 10000000).toFixed(2)} Cr`, {
      franchiseId,
      franchiseName: franchise.name,
      playerId,
      playerName: player.name,
      amount: price,
    });

    broadcastSync({ players: updatedPlayers, franchises: updatedFranchises });
  };

  // Apply Official PSL 11 Core Retentions to all 8 Franchises
  const applyOfficialPsl11Retentions = (): { count: number; totalPurseSpent: number } => {
    if(isSupabaseConfigured() || role!=="team_owner") return {count:0,totalPurseSpent:0};
    let count = 0;
    let totalPurseSpent = 0;

    const updatedFranchises = [...franchises];
    let updatedPlayers = [...players];

    Object.entries(PSL_11_SQUADS).forEach(([franchiseId, squad]) => {
      const corePlayers = squad.filter((p) => p.isOfficialCoreRetention);
      corePlayers.forEach((corePlayer) => {
        const franchiseIdx = updatedFranchises.findIndex((f) => f.id === franchiseId);
        if (franchiseIdx !== -1) {
          updatedFranchises[franchiseIdx] = {
            ...updatedFranchises[franchiseIdx],
            remainingPurse: Math.max(0, updatedFranchises[franchiseIdx].remainingPurse - corePlayer.pricePKR),
            squadCount: updatedFranchises[franchiseIdx].squadCount + 1,
          };
          count++;
          totalPurseSpent += corePlayer.pricePKR;
        }

        const playerIdx = updatedPlayers.findIndex(
          (p) => p.name.toLowerCase().trim() === corePlayer.name.toLowerCase().trim()
        );

        if (playerIdx !== -1) {
          updatedPlayers[playerIdx] = {
            ...updatedPlayers[playerIdx],
            status: "retained",
            isRetained: true,
            soldToFranchiseId: franchiseId,
            soldPrice: corePlayer.pricePKR,
            currentPrice: corePlayer.pricePKR,
          };
        } else {
          updatedPlayers.push({
            id: corePlayer.id,
            name: corePlayer.name,
            photoUrl: corePlayer.photoUrl || "https://images.icc-cricket.com/image/upload/t_player-headshot-portrait-lg-webp/prd/assets/players/generic/colored/69957.png",
            nationality: corePlayer.nationality,
            isOverseas: corePlayer.isOverseas,
            age: corePlayer.age,
            battingStyle: corePlayer.battingStyle,
            bowlingStyle: corePlayer.bowlingStyle,
            primaryRole: corePlayer.role as PlayerRole,
            category: corePlayer.category,
            basePrice: corePlayer.pricePKR,
            currentPrice: corePlayer.pricePKR,
            status: "retained",
            isRetained: true,
            soldToFranchiseId: franchiseId,
            soldPrice: corePlayer.pricePKR,
            cricinfoUrl: corePlayer.cricinfoUrl,
          });
        }
      });
    });

    setFranchises(updatedFranchises);
    setPlayers(updatedPlayers);

    addLog(
      "retention",
      `Applied official PSL 11 core retentions for all franchises (${count} star players retained, total ${(totalPurseSpent / 10000000).toFixed(2)} Cr deducted from team budgets).`
    );


    broadcastSync({
      franchises: updatedFranchises,
      players: updatedPlayers,
    });

    return { count, totalPurseSpent };
  };

  // Retain a single PSL 11 squad player for a specific franchise
  const retainPsl11SquadPlayer = (franchiseId: string, pslPlayer: Psl11SquadPlayer) => {
    if (isSupabaseConfigured() || role !== "team_owner" || franchiseId!==authenticatedFranchiseId || settings.signingsLocked || auctionStatus!=="Ready") return;
    const franchise = franchises.find((f) => f.id === franchiseId);
    if (!franchise) return;

    if (franchise.remainingPurse < pslPlayer.pricePKR) {
      alert(`${franchise.name} does not have sufficient purse for ${settings.currency || "PKR"} ${(pslPlayer.pricePKR / 10000000).toFixed(2)} Cr!`);
      return;
    }

    const updatedFranchises = franchises.map((f) =>
      f.id === franchiseId
        ? {
            ...f,
            remainingPurse: f.remainingPurse - pslPlayer.pricePKR,
            squadCount: f.squadCount + 1,
          }
        : f
    );

    let updatedPlayers = [...players];
    const playerIdx = updatedPlayers.findIndex(
      (p) => p.name.toLowerCase().trim() === pslPlayer.name.toLowerCase().trim()
    );

    if (playerIdx !== -1) {
      updatedPlayers = updatedPlayers.map((p, idx) =>
        idx === playerIdx
          ? {
              ...p,
              status: "retained" as const,
              isRetained: true,
              soldToFranchiseId: franchiseId,
              soldPrice: pslPlayer.pricePKR,
              currentPrice: pslPlayer.pricePKR,
            }
          : p
      );
    } else {
      updatedPlayers.push({
        id: pslPlayer.id,
        name: pslPlayer.name,
        photoUrl: pslPlayer.photoUrl || "https://images.icc-cricket.com/image/upload/t_player-headshot-portrait-lg-webp/prd/assets/players/generic/colored/69957.png",
        nationality: pslPlayer.nationality,
        isOverseas: pslPlayer.isOverseas,
        age: pslPlayer.age,
        battingStyle: pslPlayer.battingStyle,
        bowlingStyle: pslPlayer.bowlingStyle,
        primaryRole: pslPlayer.role as PlayerRole,
        category: pslPlayer.category,
        basePrice: pslPlayer.pricePKR,
        currentPrice: pslPlayer.pricePKR,
        status: "retained",
        isRetained: true,
        soldToFranchiseId: franchiseId,
        soldPrice: pslPlayer.pricePKR,
        cricinfoUrl: pslPlayer.cricinfoUrl,
      });
    }

    setFranchises(updatedFranchises);
    setPlayers(updatedPlayers);

    addLog(
      "retention",
      `${franchise.name} retained PSL 11 star ${pslPlayer.name} for ${settings.currency || "PKR"} ${(pslPlayer.pricePKR / 10000000).toFixed(2)} Cr.`,
      {
        franchiseId,
        franchiseName: franchise.name,
        playerName: pslPlayer.name,
        amount: pslPlayer.pricePKR,
      }
    );

    broadcastSync({
      franchises: updatedFranchises,
      players: updatedPlayers,
    });
  };

  const saveWishlist=async(next:WatchlistItem[])=>{
    if(role!=="team_owner" || !authenticatedFranchiseId || writingList.current)return false;
    if(!isSupabaseConfigured()){setWatchlists(next);return true}
    const client=getSupabase();
    if(!client || !privateStateLoadedRef.current){
      setWishlistIssue("Refresh Players to load your wishlist first.");
      return false;
    }
    writingList.current=true;
    listVersion.current++;
    setWishlistBusy(true);
    setWishlistIssue("");
    try{
      const own=next.filter(w=>w.franchiseId===authenticatedFranchiseId);
      const {error}=scoped?await client.rpc("hd_private",{r:DEFAULT_ROOM_ID,op:"wishlist",payload:{items:own}}):await client.rpc("psl_save_my_watchlist",{p_watchlist:own});
      if(error)throw error;
      setWatchlists(own);
      return true;
    }catch{
      setWishlistIssue("Wishlist change not saved. Check your connection and retry.");
      return false;
    }finally{
      writingList.current=false;
      setWishlistBusy(false);
    }
  };
  const editTarget=async(item:WatchlistItem)=>{
    if(item.franchiseId!==authenticatedFranchiseId || !watchlists.some(w=>w.playerId===item.playerId && w.franchiseId===item.franchiseId))return false;
    return saveWishlist(watchlists.map(w=>w.playerId===item.playerId && w.franchiseId===item.franchiseId ? item:w));
  };
  const toggleWatchlist = (
    franchiseId: string,
    playerId: string,
    maxBid?: number,
    notes?: string,
    priority: 'High' | 'Medium' | 'Low' = 'Medium'
  ) => {
    if(franchiseId!==authenticatedFranchiseId)return;
    const rest=watchlists.filter(w=>w.franchiseId!==franchiseId || w.playerId!==playerId);
    void saveWishlist(rest.length!==watchlists.length ? rest :
      [...watchlists,{franchiseId,playerId,maxIntendedBid:maxBid,notes,priority,addedAt:Date.now()}]);
  };

  const savePlayingXI = (franchiseId: string, playerIds: string[], captainId?: string, viceCaptainId?: string) => {
    if(role!=="team_owner" || franchiseId!==authenticatedFranchiseId)return;
    const updatedFranchises = franchises.map((f) =>
      f.id === franchiseId
        ? {
            ...f,
            playingXI: playerIds,
            captainId,
            viceCaptainId,
          }
        : f
    );
    setFranchises(updatedFranchises);
    broadcastSync({ franchises: updatedFranchises });
  };

  const proposeTrade = (tradeData: Omit<TradeOffer, "id" | "createdAt" | "status">) => {
    if(tradeData.fromFranchiseId===authenticatedFranchiseId)
      void ownerAction({op:"offer",team:tradeData.toFranchiseId,give:tradeData.offeredPlayerId,take:tradeData.requestedPlayerId,cash:tradeData.offeredCash});
  };

  const handleTradeAction = (id:string,action:"accept"|"reject"|"admin_approve"|"cancel") => {
    if(action!=="admin_approve") void ownerAction({op:action,id});
  };

  const saveSetup = (setup: AuctionSetup) => {
    if (role !== "admin") return;
    const switching = settings.id !== setup.settings.id;
    if (switching && ["Live", "Paused"].includes(auctionStatus)) return;
    const reset = switching ? {
      auctionStatus: "Ready", currentBids: [], franchiseStatuses: {}, rulePreset: setup.settings.rulePreset,
      isTimerRunning: false, timerExpiresAt: null, timer: setup.settings.defaultTimerSeconds,
      announcementOverlay: null, rtmState: null, eventLogs: [], watchlists: [], messages: [],
    } : {};
    const queue = switching || ["Draft", "Configuration", "Ready"].includes(auctionStatus)
      ? { currentPlayerIndex: Math.max(0, setup.players.findIndex(p => p.status === "upcoming")) } : {};
    const state = { ...setup, ...reset, ...queue };
    if (switching) lastFinalizedIdxRef.current = null;
    applySyncedState(state);
    broadcastSync(state);
  };

  const updateSettings = (newSettings: Partial<AuctionSettings>) => {
    if(role!=="admin")return;
    const updated = { ...settings, ...newSettings };
    if(["Live","Paused","Completed"].includes(auctionStatus)){
      updated.signingsLocked=settings.signingsLocked;
      updated.allowTradesBeforeAuction=settings.allowTradesBeforeAuction;
    }
    setSettings(updated);
    addLog("admin", "Auction settings modified.");
    broadcastSync({ settings: updated });
  };

  return (
    <AuctionContext.Provider
      value={{
        renameProfile:(name:string)=>{
          setAdminUser(prev=>prev?{...prev,name}:null);
          setFranchises(prev=>prev.map(t=>t.id===authenticatedFranchiseId?{...t,ownerName:name}:t))
        },
        deleteSharedAuction:async (blank:AuctionSetup)=>{
          const db=getSupabase();
          if(role!=="admin"||!db||["Live","Paused"].includes(auctionStatus))return false;
          const state={...blank,auctionStatus:"Ready",currentPlayerIndex:0,currentBids:[],franchiseStatuses:{},rulePreset:blank.settings.rulePreset,isTimerRunning:false,timerExpiresAt:null,timer:blank.settings.defaultTimerSeconds,announcementOverlay:null,rtmState:null,eventLogs:[],messages:[]};
          if(supabaseSaveTimeoutRef.current)clearTimeout(supabaseSaveTimeoutRef.current);
          if(scoped){
            const {error}=await db.rpc("hd_private",{r:DEFAULT_ROOM_ID,op:"delete"});
            if(error)return false;
            sessionStorage.removeItem("hd.room");location.replace("/admin");return true;
          }
          const {data,error}=await db.rpc("psl_delete_auction",{auction_id:settings.id,blank:state});
          if(error||!data)return false;
          lastFinalizedIdxRef.current=null;
          receiveRoom(data);
          return true;
        },
        saveSetup,
        role,
        authenticatedFranchiseId,
        activeFranchise,
        loginWithAccount,
        sendPasswordReset,
        registerTeamOwner,
        issueFranchiseInvite,
        loginAsAdmin,
        loginAsTeamOwner,
        logoutToSpectator,
        switchRoleDirectly,
        rulePreset,
        setRulePreset,
        auctionStatus,
        franchises,
        players,
        currentPlayer,
        currentPlayerIndex,
        currentBids,
        highestBid,
        franchiseStatuses,
        timer,
        timerExpiresAt,
        isTimerRunning,
        settings,
        watchlists,
        tradeOffers,
        eventLogs,
        rtmState,
        respondRtm,
        shuffleUpcomingPlayers,
        reEnterUnsoldPlayers,
        startAuction, openRun, setOpeningQueue, stopAutoRun,
        pauseAuction,
        finishAuction:()=>{if(role==="admin"&&(!currentPlayer||!["upcoming","live"].includes(currentPlayer.status))){setAuctionStatus("Completed");setCurrentPlayerIndex(-1);setAnnouncementOverlay(null);setIsTimerRunning(false);setTimerExpiresAt(null);setSettings(s=>({...s,openingQueue:[],openedAt:undefined}));addLog("admin","Auction complete.");broadcastSync({auctionStatus:"Completed",currentPlayerIndex:-1,announcementOverlay:null,isTimerRunning:false,timerExpiresAt:null,rtmState:null})}},
        resumeAuction,
        reopenBidding,
        bidPending,
        placeBid,
        skipCurrentPlayer,
        outCurrentPlayer,
        finalizePlayer,
        undoLastAuctionResult,
        goToNextPlayer,
        goToPreviousPlayer,
        selectPlayerForAuction,
        startRoundTwo,
        resetAuction,
        addPlayer,
        importPlayersList,
        retainPlayer,
        directSignPlayer,
        applyOfficialPsl11Retentions,
        retainPsl11SquadPlayer,
        toggleWatchlist,
        wishlistBusy,wishlistIssue,editTarget,
        savePlayingXI,
        proposeTrade,
        handleTradeAction,
        updateSettings,
        toggleBotBidding,
        botBiddingEnabled: Boolean(settings.botBiddingEnabled),
        isCloudConnected,
        claimFranchise,
        releaseFranchise,
        messages,
        sendMessage,
        deleteMessage,
        announcementOverlay,
        dismissAnnouncementOverlay,
        themeMode,
        toggleThemeMode,
        authReady:authReady && roomLoaded, authIssue, roomIssue, ownerAction, refreshAuction,
        adminUser,
        signupAdmin,
        addNewPlayerDuringAuction,
      }}
    >
      {children}
    </AuctionContext.Provider>
  );
};

export const useAuction = (): AuctionContextType => {
  const context = useContext(AuctionContext);
  if (!context) {
    throw new Error("useAuction must be used within an AuctionProvider");
  }
  return context;
};

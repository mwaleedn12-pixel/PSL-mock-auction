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
  RtmState,
  PlayerRole,
  AdminUser,
  AuctionMessage,
} from "@/types/auction";
import { INITIAL_FRANCHISES } from "@/data/initialFranchises";
import { INITIAL_PLAYERS } from "@/data/initialPlayers";
import { PSL_11_SQUADS, Psl11SquadPlayer } from "@/data/psl11Squads";
import { soundEngine } from "@/lib/audio";
import { validateBid, validatePlayingXI, getNextMinimumIncrement, tradesOpen, getMaxOverseasForSquadSize } from "@/lib/rules";
import confetti from "canvas-confetti";
import {
  getSupabase,
  isSupabaseConfigured,
  DEFAULT_ROOM_ID,
} from "@/lib/supabase";
import { demoLogin, makeDemoInvite, redeemDemoInvite } from "@/lib/demo";
import { usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";

type RoomRow = { state: Record<string, unknown>; revision: number };
type ActionResult = { success: boolean; message: string };

function ownerMessage(row: Record<string, unknown>): AuctionMessage {
  return {
    id: String(row.id), senderId: String(row.sender_id), senderName: String(row.sender_name),
    senderRole: row.sender_role as UserRole, franchiseId: row.franchise_id as string | undefined,
    franchiseName: INITIAL_FRANCHISES.find(team => team.id === row.franchise_id)?.name,
    channel: "owners", text: String(row.message), timestamp: Date.parse(String(row.created_at)),
  };
}

interface AuctionContextType {
  accountEmail: string;
  clockOffset: number;
  nominations: Record<string,string[]>;
  nominate: (id: string, selected: boolean) => void;
  demoHost: (email:string, password:string, signup:boolean) => Promise<string>;
  schedule: (iso: string) => void;
  cancelSchedule: () => void;
  setPool: (list: Player[]) => void;
  // Authentication & RBAC (3 Roles: admin, team_owner, spectator)
  role: UserRole;
  authenticatedFranchiseId: string | null;
  activeFranchise: Franchise | undefined;
  loginWithAccount: (email: string, password: string, expectedRole: "admin") => Promise<{ success: boolean; message: string }>;
  sendPasswordReset: (email: string) => Promise<{ success: boolean; message: string }>;
  joinTeam: (name: string, inviteCode: string, franchiseId: string) => Promise<{ success: boolean; message: string }>;
  issueFranchiseInvite: (franchiseId: string) => Promise<{ success: boolean; code?: string; message: string }>;
  logoutToSpectator: () => void;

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
  tradeOffers: TradeOffer[];
  eventLogs: AuctionEventLog[];

  // Right to Match (RTM) State & Actions
  rtmState: RtmState | null;
  exerciseRtm: () => void;
  declineRtmInitial: () => void;
  submitRtmRaise: (newAmount: number) => Promise<ActionResult>;
  acceptRtmFinal: () => void;
  declineRtmFinal: () => void;
  cancelRtm: () => void;

  // Player Queue Organization
  shuffleUpcomingPlayers: () => void;
  reEnterUnsoldPlayers: (selectedPlayerIds?: string[], discountPercent?: number) => void;

  // Actions
  startAuction: () => void;
  pauseAuction: () => void;
  resumeAuction: () => void;
  placeBid: (franchiseId?: string, customAmount?: number) => Promise<ActionResult>;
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
  proposeTrade: (trade: Omit<TradeOffer, "id" | "createdAt" | "status">) => Promise<boolean>;
  handleTradeAction: (tradeId: string, action: 'accept' | 'reject' | 'admin_approve' | 'cancel') => void;
  updateSettings: (newSettings: Partial<AuctionSettings>) => boolean;
  toggleBotBidding: () => void;
  botBiddingEnabled: boolean;
  isCloudConnected: boolean;

  // First-Come-First-Serve Team Selection & Owner Identity


  // Real-time Chat Channels
  messages: AuctionMessage[];
  sendMessage: (channel: 'owners' | 'spectators', text: string) => void;
  deleteMessage: (messageId: string) => void;

  // Broadcast Overlay for Sold / Unsold celebrations
  announcementOverlay: { type: "sold" | "unsold"; player: Player; franchise?: Franchise; amount?: number } | null;
  dismissAnnouncementOverlay: () => void;

  // Theme Mode (Broadcast Dark default as requested vs Stadium Light)
  themeMode: "broadcast_dark" | "stadium_light";
  toggleThemeMode: () => void;

  // Admin Account & Sign-up
  adminUser: AdminUser | null;

  // Live Player addition during auction
  addNewPlayerDuringAuction: (player: Partial<Player>) => void;
}

const DEFAULT_SETTINGS: AuctionSettings = {
  id: "psl-12-default",
  name: "PSL 12 Mock Auction",
  roomCode: "PSL12-AUCTION-2027",
  season: "PSL Season 12",
  rulePreset: "PSL12",
  currency: "PKR",
  totalPursePerTeam: 450000000, // 45 Crore standard
  maxQualifyingPurse: 505000000, // 50.5 Crore qualifying
  minSpendRequirement: 365000000, // 36.5 Crore
  minSquadSize: 16,
  maxSquadSize: 20,
  minOverseasPlayingXI: 3,
  maxOverseasPlayingXI: 4,
  minUncappedU23Squad: 0,
  minUncappedU23PlayingXI: 0,
  maxRetentions: 4,
  maxDirectForeignSignings: 1,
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

const STORAGE_KEY = "psl_12_mock_auction_state_v5";
const AUTH_SESSION_KEY = "psl_12_mock_auction_session_auth_v5";

const AuctionContext = createContext<AuctionContextType | undefined>(undefined);

export const AuctionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Only an authenticated database profile can grant access in cloud mode.
  const [clockOffset, setClockOffset] = useState(0);
  const [lotId, setLotId] = useState<string>();
  const [nominations, setNominations] = useState<Record<string,string[]>>({});
  const [role, setRole] = useState<UserRole>("spectator");
  const [authenticatedFranchiseId, setAuthenticatedFranchiseId] = useState<string | null>(null);

  // Core Auction Shared State
  const [rulePreset, setRulePresetState] = useState<RulePreset>("PSL12");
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
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const path = usePathname();
  const [themeMode, setThemeMode] = useState<"broadcast_dark" | "stadium_light">("broadcast_dark");
  useEffect(() => { if (localStorage.getItem("psl.theme") === "stadium_light") setThemeMode("stadium_light"); }, []);
  const [announcementOverlay, setAnnouncementOverlay] = useState<{
    type: "sold" | "unsold";
    player: Player;
    franchise?: Franchise;
    amount?: number;
  } | null>(null);

  const toggleThemeMode = () => {
    const next = themeMode === "broadcast_dark" ? "stadium_light" : "broadcast_dark";
    setThemeMode(next);
    localStorage.setItem("psl.theme",next);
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

  const [syncError, setSyncError] = useState("");
  const [roomReady, setRoomReady] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [accountEmail, setAccountEmail] = useState("");
  const [accountId, setAccountId] = useState("");
  const [watchlistReady, setWatchlistReady] = useState(false);
  const authVersion = useRef(0);
  const signingIn = useRef(false);
  const preview = useRef(false);
  const revision = useRef(-1);
  const dirty = useRef(false);
  const saving = useRef(false);
  const [saveCycle, setSaveCycle] = useState(0);
  const lastFinalizedIdxRef = useRef<number | null>(null);
  const cloud = isSupabaseConfigured();

  const applySyncedState = useCallback((syncData: Record<string, unknown>) => {
    setLotId(syncData.lotId as string | undefined);
    setNominations((syncData.nominations ?? {}) as Record<string,string[]>);
    if (syncData.franchises) setFranchises((syncData.franchises as Franchise[]).map(f => {
      const current = INITIAL_FRANCHISES.find(t=>t.id===f.id);
      return current ? {...f,name:current.name,shortName:current.shortName,logo:current.logo} : f;
    }));
    if (syncData.players) setPlayers((syncData.players as Player[]).map(p =>
      p.profileSource ? p : {...p, stats: undefined, photoUrl: ""}));
    if (syncData.auctionStatus) setAuctionStatus(syncData.auctionStatus as AuctionStatus);
    if (typeof syncData.currentPlayerIndex === "number") setCurrentPlayerIndex(syncData.currentPlayerIndex);
    if (syncData.currentBids) setCurrentBids(syncData.currentBids as Bid[]);
    if (syncData.franchiseStatuses) setFranchiseStatuses(syncData.franchiseStatuses as Record<string, "active" | "skipped" | "out">);
    if (typeof syncData.timer === "number") setTimer(syncData.timer);
    if (typeof syncData.timerExpiresAt === "number" || syncData.timerExpiresAt === null) {
      setTimerExpiresAt(syncData.timerExpiresAt);
    }
    if (typeof syncData.isTimerRunning === "boolean") setIsTimerRunning(syncData.isTimerRunning);
    if (syncData.isTimerRunning) lastFinalizedIdxRef.current = null;
    if (syncData.settings) setSettings(syncData.settings as AuctionSettings);
    if (syncData.rulePreset) setRulePresetState(syncData.rulePreset as RulePreset);
    if (syncData.tradeOffers) setTradeOffers(syncData.tradeOffers as TradeOffer[]);
    if (syncData.eventLogs) setEventLogs(syncData.eventLogs as AuctionEventLog[]);
    if ("rtmState" in syncData) setRtmState(syncData.rtmState as RtmState | null);
    if (Array.isArray(syncData.messages)) {
      const publicMessages = (syncData.messages as AuctionMessage[]).filter(m => m.channel === "spectators");
      setMessages(current => [...current.filter(m => m.channel === "owners"), ...publicMessages]);
    }
  }, []);

  const applyRoom = useCallback((row: RoomRow, force = false) => {
    if (!row || !row.state || !Number.isSafeInteger(Number(row.revision))) {
      setSyncError("Room sync failed. Check the database migration.");
      return;
    }
    if (row.revision < revision.current || (!force && Number(row.revision) === revision.current)) return;
    // If a second admin action was made in flight, keep it until the first
    // acknowledgement advances our revision. A concurrent team action wins.
    if (!force && saving.current && dirty.current && Number(row.revision) === revision.current + 1) return;
    revision.current = Number(row.revision);
    dirty.current = false;
    applySyncedState(row.state);
    setRoomReady(true);
  }, [applySyncedState]);

  const refreshRoom = useCallback(async (force = false) => {
    const client = getSupabase();
    if (!client) return;
    const { data, error } = await client.from("psl_auction_rooms").select("state,revision")
      .eq("room_id", DEFAULT_ROOM_ID).maybeSingle();
    if (error) {
      setSyncError("Room unavailable. Check your connection and Supabase setup.");
      return;
    }
    applyRoom(data || { revision: 0, state: {} }, force);
  }, [applyRoom]);

  // Only explicit actions publish state. Realtime updates and clock ticks never write back.
  const markChanged = useCallback(() => {
    dirty.current = true;
  }, []);

  useEffect(() => {
    if (!roomReady || !authReady) return;
    if (!dirty.current && revision.current !== 0) return;
    const state = {
      lotId, nominations, franchises, players, auctionStatus, currentPlayerIndex, currentBids, franchiseStatuses,
      settings, rulePreset, tradeOffers, eventLogs, rtmState, timer, timerExpiresAt, isTimerRunning,
      messages: messages.filter(m => m.channel === "spectators"),
    };
    if (!cloud) {
      if (dirty.current) {
        dirty.current = false;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
      }
      return;
    }
    if (role !== "admin" || revision.current < 0 || saving.current) return;
    const client = getSupabase();
    if (!client) return;
    dirty.current = false;
    saving.current = true;
    const version = authVersion.current;
    const expectedRevision = revision.current;
    void client.rpc("psl_save_auction_state", {
      p_room_id: DEFAULT_ROOM_ID, p_revision: expectedRevision, p_state: state,
    }).then(async ({ data, error }) => {
      saving.current = false;
      if (version !== authVersion.current) return;
      if (error || !data) {
        setAnnouncementOverlay(null);
        setSyncError(error?.message || "Room changes were not saved.");
        dirty.current = false;
        if (revision.current === 0) setRoomReady(false);
        else await refreshRoom(true);
        return;
      }
      const saved = Array.isArray(data) ? data[0] : data;
      if (dirty.current && Number(saved?.revision) === expectedRevision + 1 && revision.current <= Number(saved.revision)) {
        revision.current = Number(saved.revision);
        setSaveCycle(cycle => cycle + 1);
      } else {
        applyRoom(saved, true);
      }
    });
  }, [lotId, nominations, saveCycle, roomReady, authReady, role, cloud, franchises, players, auctionStatus, currentPlayerIndex,
    currentBids, franchiseStatuses, settings, rulePreset, tradeOffers, eventLogs, rtmState,
    timer, timerExpiresAt, isTimerRunning, messages, applyRoom, refreshRoom]);

  const clearIdentity = useCallback(() => {
    authVersion.current++;
    dirty.current = false;
    setRole("spectator");
    setAuthenticatedFranchiseId(null);
    setAccountId("");
    setAccountEmail("");
    setAdminUser(null);
    setWatchlistReady(false);
    setAnnouncementOverlay(null);
    setWatchlists([]);
    setMessages(current => current.filter(m => m.channel === "spectators"));
  }, []);

  const restoreRole = useCallback(async (user: User | null, expected?: "admin" | "team_owner") => {
    const client = getSupabase();
    clearIdentity();
    const version = authVersion.current;
    if (!client || !user) {
      setAuthReady(true);
      return { success: false, message: "Sign in to continue." };
    }
    const { data: profile, error } = await client.from("psl_user_roles")
      .select("role, franchise_id, display_name").eq("user_id", user.id).maybeSingle();
    if (version !== authVersion.current) return { success: false, message: "Session changed." };
    setAuthReady(true);
    if (error || (expected && expected !== profile?.role)) {
      await client.auth.signOut({ scope: "local" });
      return { success: false, message: error?.message || "This account is not assigned to that role." };
    }
    setAccountId(user.id);
    setAccountEmail(user.email || "");
    if (profile?.role === "admin") {
      setAdminUser({ id: user.id, email: user.email || "", name: profile.display_name || "Auctioneer", createdAt: Date.parse(user.created_at) });
      setRole("admin");
    } else if (profile?.role === "team_owner" && INITIAL_FRANCHISES.some(f => f.id === profile.franchise_id)) {
      setAuthenticatedFranchiseId(profile.franchise_id);
      setRole("team_owner");
    } else {
      return { success: false, message: "No role assigned. Ask the host for an invitation." };
    }
    return { success: true, message: "Signed in." };
  }, [clearIdentity]);

  useEffect(() => {
    if (!cloud) {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) applySyncedState(JSON.parse(saved));
        const demoTeam = sessionStorage.getItem(AUTH_SESSION_KEY);
        if (new URLSearchParams(location.search).get("role") === "spectator" || (location.pathname==="/join" && location.hash.includes("invite="))) {
          sessionStorage.removeItem(AUTH_SESSION_KEY);
        } else if (demoTeam === "demo-host") {
          setRole("admin");
        } else if (demoTeam && INITIAL_FRANCHISES.some(f => f.id === demoTeam)) {
          setRole("team_owner");
          setAuthenticatedFranchiseId(demoTeam);
        }
      } catch {}
      setRoomReady(true);
      setAuthReady(true);
      const receive = (event: StorageEvent) => {
        if (event.key === STORAGE_KEY && event.newValue) applySyncedState(JSON.parse(event.newValue));
      };
      window.addEventListener("storage", receive);
      return () => window.removeEventListener("storage", receive);
    }

    const client = getSupabase();
    if (!client) {
      setSyncError("Check the Supabase connection settings.");
      return;
    }
    let active = true;
    preview.current = new URLSearchParams(location.search).get("role") === "spectator";
    const { data: auth } = client.auth.onAuthStateChange((event, session) => {
      if (preview.current) { setAuthReady(true); return; }
      if (signingIn.current && event !== "SIGNED_OUT") return;
      const version = authVersion.current;
      window.setTimeout(() => {
        if (active && version === authVersion.current && !signingIn.current) void restoreRole(session?.user || null);
      }, 0);
    });
    void refreshRoom();
    const channel = client.channel("psl_live_auction_channel")
      .on("postgres_changes", { event: "*", schema: "public", table: "psl_auction_rooms", filter: `room_id=eq.${DEFAULT_ROOM_ID}` },
        payload => {
          const row = payload.new as RoomRow;
          if (row.state) applyRoom(row);
          else void refreshRoom(true);
        })
      .subscribe(status => {
        setIsCloudConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void refreshRoom();
      });
    return () => {
      active = false;
      auth.subscription.unsubscribe();
      void client.removeChannel(channel);
    };
  }, [cloud, restoreRole, applySyncedState, applyRoom, refreshRoom]);

  // Realtime carries changes. Check the revision even when a socket silently
  // drops a large update. Only the database advances a live cloud room.
  useEffect(() => {
    const client = getSupabase();
    if (!client || !cloud) return;
    let active = true, busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      const start = Date.now();
      try {
        const { data, error } = await client.rpc("psl_tick");
        if (!active) return;
        if (error || !data) {
          setSyncError(error?.message || "Auction clock unavailable.");
          return;
        }
        const end = Date.now();
        if (end - start < 2000) setClockOffset(Math.round(data.nowMs - (start + end) / 2));
        if (Number(data.revision) > revision.current) await refreshRoom();
      } finally { busy = false; }
    };
    void check();
    const poll = setInterval(check, ["Live","Scheduled"].includes(auctionStatus) ? 1000 : 5000);
    window.addEventListener("focus",check);
    window.addEventListener("online",check);
    return () => {
      active = false;
      clearInterval(poll);
      window.removeEventListener("focus",check);
      window.removeEventListener("online",check);
    };
  }, [cloud, auctionStatus, refreshRoom]);

  useEffect(() => {
    if (!cloud && authenticatedFranchiseId) {
      try { setWatchlists(JSON.parse(sessionStorage.getItem("wishlist-" + authenticatedFranchiseId) || "[]")); }
      catch { setWatchlists([]); }
    }
  }, [cloud,authenticatedFranchiseId]);

  // Private state has a separate lifecycle and never enters the room snapshot.
  useEffect(() => {
    const client = getSupabase();
    if (!client || !accountId || role === "spectator") return;
    const version = authVersion.current;
    let active = true;
    const current = () => active && version === authVersion.current;
    const loadChat = async () => {
      const { data, error } = await client.from("psl_auction_owner_messages").select("*")
        .order("created_at", { ascending: false }).limit(200);
      if (!current()) return;
      if (error) return setSyncError(error.message);
      setMessages(previous => [...previous.filter(m => m.channel === "spectators"), ...data.reverse().map(ownerMessage)]);
    };
    const loadList = async () => {
      if (!authenticatedFranchiseId) return;
      const { data, error } = await client.from("psl_private_team_state").select("watchlists")
        .eq("franchise_id", authenticatedFranchiseId).maybeSingle();
      if (!current()) return;
      if (error) return setSyncError(error.message);
      setWatchlists(data?.watchlists || []);
      setWatchlistReady(true);
    };
    const channel = client.channel("psl_private_" + accountId)
      .on("postgres_changes", { event: "*", schema: "public", table: "psl_auction_owner_messages" }, loadChat);
    if (authenticatedFranchiseId) channel.on("postgres_changes", {
      event: "*", schema: "public", table: "psl_private_team_state", filter: "franchise_id=eq." + authenticatedFranchiseId,
    }, loadList);
    channel.subscribe(status => {
      if (status === "SUBSCRIBED") { void loadChat(); void loadList(); }
    });
    void loadChat();
    void loadList();
    return () => { active = false; void client.removeChannel(channel); };
  }, [role, authenticatedFranchiseId, accountId]);

  const teamAction = async (action: string, payload: Record<string, unknown>) => {
    const client = getSupabase();
    if (!client || role === "spectator") return { success: false, message: "Sign in first." };
    const { data, error } = await client.rpc("psl_team_action", { p_action: action, p_data: { ...payload, lotId } });
    if (error || !data) {
      const message = error?.message || "Action failed. Please retry.";
      setSyncError(message);
      void refreshRoom();
      return { success: false, message };
    }
    applyRoom(Array.isArray(data) ? data[0] : data);
    return { success: true, message: "Saved." };
  };

  // Derived current player, highest bid, and active franchise
  const currentPlayer = ["Ready","Configuration","Draft"].includes(auctionStatus)
    ? players.find(p => p.status === "upcoming") ?? null
    : auctionStatus === "Completed" ? null : players[currentPlayerIndex] || null;
  const highestBid = currentBids.length > 0 ? currentBids[currentBids.length - 1] : null;
  const activeFranchise = authenticatedFranchiseId
    ? franchises.find((f) => f.id === authenticatedFranchiseId)
    : undefined;

  const loginWithAccount = async (email: string, password: string, expectedRole: "admin") => {
    const client = getSupabase();
    if (!client) return { success: false, message: "Secure accounts require Supabase to be configured." };
    preview.current = false;
    signingIn.current = true;
    try {
      const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (error || !data.user) return { success: false, message: error?.message || "Sign-in failed." };
      return await restoreRole(data.user, expectedRole);
    } finally {
      signingIn.current = false;
    }
  };

  const joinTeam = async (name: string, inviteCode: string, team: string) => {
    const code = inviteCode.trim().toUpperCase();
    if (role !== "spectator" || !franchises.some(f => f.id === team && !f.isClaimed)
        || !/^[A-F0-9]{36}$/.test(code) || name.trim().length < 2 || name.trim().length > 60)
      return {success:false,message:"Check your name, team and private invitation."};
    if (!cloud) {
      if (!redeemDemoInvite(team,code)) return {success:false,message:"Invalid, used or expired invitation. Ask the admin for a new link."};
      return claimFranchise(team,name.trim());
    }
    const client = getSupabase()!;
    signingIn.current = true;
    preview.current = false;
    try {
      const {data} = await client.auth.getSession();
      let user = data.session?.user;
      if(user && !user.is_anonymous) return {success:false,message:"Sign out of the admin account before using an invitation."};
      if (!user) {
        const guest = await client.auth.signInAnonymously();
        if(guest.error || !guest.data.user) return {success:false,message:"Guest access is unavailable. Ask the admin to enable anonymous sign-ins."};
        user = guest.data.user;
      }
      const result = await client.rpc("psl_claim_franchise", {p_code:code,p_display_name:name.trim(),p_franchise_id:team});
      if(result.error || result.data!==team) return {success:false,message:result.error?.message || "Invalid or expired invitation."};
      await refreshRoom();
      return await restoreRole(user,"team_owner");
    } finally { signingIn.current = false; }
  };

  const issueFranchiseInvite = async (franchiseId: string) => {
    if (role !== "admin" || !franchises.some(f => f.id === franchiseId && !f.isClaimed))
      return { success: false, message: "Choose an unclaimed team as admin." };
    if(!cloud) return {success:true,code:makeDemoInvite(franchiseId),message:"Invitation ready."};
    const client = getSupabase()!;
    const { data, error } = await client.rpc("psl_issue_franchise_invite", {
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
    setEventLogs((prev) => [newLog, ...prev.slice(0, 199)]);
  };

  const sendPasswordReset = async (email: string) => {
    const client = getSupabase();
    if (!client) return { success: false, message: "Password recovery requires Supabase to be configured." };
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return { success: false, message: error.message };
    return { success: true, message: "If this email has an account, a password reset link is on its way." };
  };

  const demoHost = async (email:string,password:string,signup:boolean) => {
    if (cloud || role !== "spectator") return "Demo login unavailable.";
    const error = await demoLogin(email,password,signup);
    if(error) return error;
    sessionStorage.setItem(AUTH_SESSION_KEY, "demo-host");
    setRole("admin");
    return "";
  };

  const claimFranchise = (franchiseId: string, ownerName: string) => {
    if (cloud || role !== "spectator" || !ownerName.trim()) {
      return { success: false, message: "Use a one-time franchise invitation to create a secure owner account." };
    }
    const f = franchises.find((t) => t.id === franchiseId);
    if (!f) return { success: false, message: "Franchise not found." };
    if (f.isClaimed) {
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
        sessionStorage.setItem(AUTH_SESSION_KEY, franchiseId);
      } catch {}
    }

    markChanged();
    addLog("admin", `${ownerName} claimed ownership of ${f.name}.`);
    return { success: true, message: `Successfully claimed ${f.name} as ${ownerName}!` };
  };

  const sendMessage = (channel: "owners" | "spectators", text: string) => {
    if (!text.trim() || text.trim().length > 500 || role === "spectator") return;
    const currentTeam = activeFranchise;
    if (cloud && channel === "owners") {
      const version = authVersion.current;
      void getSupabase()?.rpc("psl_post_owner_message", { p_message: text.trim() }).then(({ data, error }) => {
        if (version !== authVersion.current) return;
        if (error || !data) return setSyncError(error?.message || "Message was not sent.");
        const added = ownerMessage(Array.isArray(data) ? data[0] : data);
        setMessages(current => current.some(m => m.id === added.id) ? current : [...current, added]);
      });
      return;
    }
    if (cloud && role === "team_owner") {
      void teamAction("message", { franchiseId: authenticatedFranchiseId, text });
      return;
    }
    const newMsg: AuctionMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      senderId: role === "admin" ? "admin" : (currentTeam?.id || "spectator"),
      senderName: role === "admin" ? (adminUser?.name || "Auctioneer") : (currentTeam?.ownerName || "Fan / Spectator"),
      senderRole: role,
      franchiseId: currentTeam?.id,
      franchiseName: currentTeam?.name,
      channel,
      text: text.trim(),
      timestamp: Date.now(),
    };
    const updatedMessages = [...messages, newMsg];
    setMessages(updatedMessages);
    markChanged();
  };

  const deleteMessage = (messageId: string) => {
    if (role !== "admin") return;
    if (cloud && messages.find(m => m.id === messageId)?.channel === "owners") {
      void getSupabase()?.rpc("psl_delete_owner_message", { p_message_id: messageId }).then(({ error }) => {
        if (error) setSyncError(error.message);
        else setMessages(current => current.filter(m => m.id !== messageId));
      });
      return;
    }
    const updatedMessages = messages.filter((m) => m.id !== messageId);
    setMessages(updatedMessages);
    markChanged();
  };

  const addNewPlayerDuringAuction = (newPlayerData: Partial<Player>) => {
    if (role !== "admin") return;
    const id = `p-live-${Date.now()}`;
    const newPlayer: Player = {
      id,
      name: newPlayerData.name || "Custom Player",
      photoUrl: newPlayerData.photoUrl || "",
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
      stats: newPlayerData.profileSource ? newPlayerData.stats : undefined,
      profileSource: newPlayerData.profileSource,
    };

    const updatedPlayers = [...players, newPlayer];
    setPlayers(updatedPlayers);
    markChanged();
    addLog("admin", `Admin added new player to auction pool: ${newPlayer.name} (${newPlayer.category})`);
  };

  const logoutToSpectator = () => {
    clearIdentity();
    if (cloud && !preview.current) void getSupabase()?.auth.signOut({ scope: "local" });
    if (!cloud) sessionStorage.removeItem(AUTH_SESSION_KEY);
  };

  // Rule Preset Selector
  const setRulePreset = (preset: RulePreset) => {
    if (role !== "admin") return;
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
    markChanged();
  };

  // Navigate to Next Player
  const goToNextPlayer = useCallback(() => {
    if (role !== "admin") return;
    setAnnouncementOverlay(null);
    setCurrentBids([]);
    setFranchiseStatuses({});
    const duration = settings.defaultTimerSeconds || 30;
    setTimer(duration);
    setRtmState(null);

    let nextIdx = currentPlayerIndex + 1;
    while (nextIdx < players.length && players[nextIdx].status !== "upcoming") {
      nextIdx++;
    }

    if (nextIdx < players.length) {
      setCurrentPlayerIndex(nextIdx);
      const isLive = auctionStatus === "Live";
      const expiresAt = isLive ? Date.now() + duration * 1000 : null;
      setIsTimerRunning(isLive);
      setTimerExpiresAt(expiresAt);
      lastFinalizedIdxRef.current = null;
      if (isLive) {
        soundEngine.speakAnnouncement(
          `Next player: ${players[nextIdx].name}, category ${players[nextIdx].category}, base price ${(players[nextIdx].basePrice / 10000000).toFixed(2)} Crore.`
        );
      }
      markChanged();
    } else {
      setAuctionStatus("Completed");
      setIsTimerRunning(false);
      setTimerExpiresAt(null);
      soundEngine.speakAnnouncement("The PSL Mock Auction has successfully concluded!");
      addLog("admin", "Auction completed. All players processed.");
      markChanged();
    }
  }, [role, currentPlayerIndex, players, auctionStatus, settings.defaultTimerSeconds, markChanged]);

  // Complete a confirmed sale (direct or via RTM)
  const completePlayerSale = useCallback(
    (playerToSell: Player, soldToFranchiseId: string, soldPrice: number, isRtmSale: boolean = false) => {
      if (role !== "admin" || playerToSell.status !== "upcoming") return;
      const winningTeam = franchises.find((f) => f.id === soldToFranchiseId);
      soundEngine.playGavelHammerSound();
      soundEngine.playSoldFanfare();
      soundEngine.speakAnnouncement(
        `${playerToSell.name} sold to ${winningTeam?.name || "franchise"} for PKR ${(soldPrice / 10000000).toFixed(2)} Crore${isRtmSale ? " via Right to Match!" : "!"}`
      );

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

      // Trigger SOLD Celebration Overlay Banner
      setAnnouncementOverlay({
        type: "sold",
        player: { ...playerToSell, soldPrice, soldToFranchiseId },
        franchise: winningTeam,
        amount: soldPrice,
      });
      soundEngine.playGavelHammerSound();
      markChanged();
    },
    [role, franchises, players, goToNextPlayer, markChanged]
  );

  // Finalize current player (Sold, Unsold, or Trigger RTM)
  const finalizePlayer = useCallback(
    (forceSold?: boolean, winningBidParam?: Bid | null) => {
      const current = players[currentPlayerIndex];
      if (role !== "admin" || auctionStatus !== "Live" || rtmState || current?.status !== "upcoming") return;

      if (cloud) {
        setTimerExpiresAt(1);
        markChanged();
        return;
      }
      const finalBid = winningBidParam !== undefined ? winningBidParam : (currentBids.length > 0 ? currentBids[currentBids.length - 1] : null);
      if (forceSold && !finalBid) return;
      const isSold = forceSold !== undefined ? forceSold : !!finalBid;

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
            validateBid(finalBid.amount, current, originalFranchise, null, players, settings.minSquadSize, settings.maxSquadSize, 6000000, settings).valid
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
            soundEngine.speakAnnouncement(
              `${originalFranchise.name} has the Right to Match for ${current.name}!`
            );
            addLog(
              "rtm",
              `RTM Available: ${originalFranchise.name} can match ${finalBid.franchiseName}'s bid of PKR ${(finalBid.amount / 10000000).toFixed(2)} Cr for ${current.name}`,
              {
                playerId: current.id,
                playerName: current.name,
                franchiseId: originalFranchise.id,
                franchiseName: originalFranchise.name,
                amount: finalBid.amount,
              }
            );
            markChanged();
            return;
          }
        }

        // Direct standard sale
        completePlayerSale(current, finalBid.franchiseId, finalBid.amount, false);
      } else {
        setAnnouncementOverlay({
          type: "unsold",
          player: current,
        });
        soundEngine.playGavelHammerSound();
        soundEngine.speakAnnouncement(`${current.name} remains unsold.`);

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

        markChanged();
      }
    },
    [role, auctionStatus, rtmState, players, currentPlayerIndex, currentBids, franchises, settings.enableRTM, completePlayerSale, goToNextPlayer, markChanged]
  );

  useEffect(() => {
    if (cloud || role !== "admin" || auctionStatus !== "Live" || isTimerRunning || rtmState ||
        !currentPlayer || !["sold", "unsold"].includes(currentPlayer.status)) return;
    const timeout = setTimeout(goToNextPlayer, 1000);
    return () => clearTimeout(timeout);
  }, [role, auctionStatus, isTimerRunning, rtmState, currentPlayer, goToNextPlayer]);

  const undoLastAuctionResult = () => {
    if (role !== "admin") return { success: false, message: "Auctioneer access required." };
    if (isTimerRunning || currentBids.length > 0 || rtmState) {
      return { success: false, message: "Pause the current lot and finish or cancel its bids before undoing." };
    }
    const lastResultIndex = eventLogs.findIndex((log) => log.type === "sold" || log.type === "unsold");
    if (lastResultIndex === -1) return { success: false, message: "There is no auction result to undo." };
    const lastResult = eventLogs[lastResultIndex];
    const targetIndex = players.findIndex((player) => player.id === lastResult.playerId);
    if (targetIndex === -1) return { success: false, message: "The player from the last result could not be found." };
    const target = players[targetIndex];
    if (target.status !== lastResult.type || target.soldToFranchiseId !== lastResult.franchiseId) {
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
      description: `Auctioneer undid the ${lastResult.type} result for ${target.name}.`,
    };
    const updatedEventLogs = [undoLog, ...eventLogs.filter((_, index) => index !== lastResultIndex)].slice(0, 200);
    const duration = settings.defaultTimerSeconds || 30;

    setPlayers(updatedPlayers);
    setFranchises(updatedFranchises);
    setCurrentPlayerIndex(targetIndex);
    setCurrentBids([]);
    setFranchiseStatuses({});
    setTimer(duration);
    setTimerExpiresAt(null);
    setIsTimerRunning(false);
    setAuctionStatus("Paused");
    setRtmState(null);
    setAnnouncementOverlay(null);
    setEventLogs(updatedEventLogs);
    lastFinalizedIdxRef.current = null;
    markChanged();
    return { success: true, message: `${target.name} is back in the queue. The auction is paused.` };
  };

  const canActFor = (id?: string | null) => Boolean(id) &&
    (role === "admin" || (role === "team_owner" && id === authenticatedFranchiseId));
  const rtmAction = (action: string, amount?: number) => teamAction(action, {
    franchiseId: action === "raise" ? rtmState?.highestBidderFranchiseId : rtmState?.originalFranchiseId, stage: rtmState?.stage, playerId: rtmState?.playerId, amount,
  });

  // In the browser demo the owner sends a decision. Only the admin tab
  // finalizes the sale, debits the purse and advances the shared queue.
  const finishDemoRtm = (decision:"match"|"decline") => {
    if (!rtmState || rtmState.decision) return;
    setRtmState({...rtmState, decision});
    markChanged();
  };

  // RTM Action Handlers
  const exerciseRtm = () => {
    if (!rtmState || rtmState.stage !== "prompt_rtm") return;
    if (!canActFor(rtmState.originalFranchiseId) || rtmState.decision) return;
    if (cloud) { void rtmAction("exercise"); return; }
    const nextState: RtmState = {
      ...rtmState,
      stage: "awaiting_raise",
      expiresAt: Date.now() + 30000,
    };
    setRtmState(nextState);
    soundEngine.playRtmAlert();
    soundEngine.speakAnnouncement(
      `${rtmState.originalFranchiseName} has exercised Right to Match! ${rtmState.highestBidderFranchiseName}, enter your final revised bid.`
    );
    addLog(
      "rtm",
      `${rtmState.originalFranchiseName} exercised RTM for ${currentPlayer?.name}! Awaiting final price raise from ${rtmState.highestBidderFranchiseName}.`,
      {
        franchiseId: rtmState.originalFranchiseId,
        franchiseName: rtmState.originalFranchiseName,
      }
    );
    markChanged();
  };

  const declineRtmInitial = () => {
    if (!rtmState || rtmState.stage !== "prompt_rtm") return;
    if (!canActFor(rtmState.originalFranchiseId) || rtmState.decision) return;
    if (cloud) { void rtmAction("decline"); return; }
    if (role === "team_owner") return finishDemoRtm("decline");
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

  const submitRtmRaise = async (newAmount: number): Promise<ActionResult> => {
    if (!rtmState || rtmState.stage !== "awaiting_raise" || rtmState.decision) {
      return { success: false, message: "RTM is not awaiting a revised bid." };
    }
    const bidder = franchises.find(f => f.id === rtmState.highestBidderFranchiseId);
    if (!bidder || !currentPlayer || !canActFor(bidder.id)) return { success: false, message: "Highest bidder required." };
    if (!Number.isSafeInteger(newAmount) || newAmount <= rtmState.initialBidAmount) return { success: false, message: "Enter a higher final price." };
    const check = validateBid(newAmount, currentPlayer, bidder, null, players, settings.minSquadSize, settings.maxSquadSize, 6000000, settings);
    if (!check.valid) return { success: false, message: check.reason! };
    if (cloud) return rtmAction("raise", newAmount);

    const nextState: RtmState = {
      ...rtmState,
      revisedBidAmount: newAmount,
      stage: "rtm_decision",
      expiresAt: Date.now() + 30000,
    };
    setRtmState(nextState);
    soundEngine.playBidSound();
    soundEngine.speakAnnouncement(
      `${rtmState.highestBidderFranchiseName} has raised the price to PKR ${(newAmount / 10000000).toFixed(2)} Crore! ${rtmState.originalFranchiseName}, do you accept?`
    );
    addLog(
      "rtm",
      `${rtmState.highestBidderFranchiseName} raised final bid to PKR ${(newAmount / 10000000).toFixed(2)} Cr. ${rtmState.originalFranchiseName} deciding to match.`,
      {
        franchiseId: rtmState.highestBidderFranchiseId,
        franchiseName: rtmState.highestBidderFranchiseName,
        amount: newAmount,
      }
    );
    markChanged();
    return { success: true, message: `Final price raised to PKR ${(newAmount / 10000000).toFixed(2)} Cr.` };
  };

  const acceptRtmFinal = () => {
    if (!rtmState || rtmState.stage !== "rtm_decision" || !rtmState.revisedBidAmount) return;
    if (!canActFor(rtmState.originalFranchiseId) || rtmState.decision) return;
    if (cloud) { void rtmAction("match"); return; }
    const current = players.find((p) => p.id === rtmState.playerId);
    if (current) {
      const original = franchises.find(f => f.id === rtmState.originalFranchiseId);
      if (!original || !validateBid(rtmState.revisedBidAmount, current, original, null, players, settings.minSquadSize, settings.maxSquadSize, 6000000, settings).valid) {
        setSyncError("This franchise cannot afford the revised bid.");
        return;
      }
      if (role === "team_owner") return finishDemoRtm("match");
      completePlayerSale(current, original.id, rtmState.revisedBidAmount, true);
    }
  };

  const declineRtmFinal = () => {
    if (!rtmState || rtmState.stage !== "rtm_decision" || !rtmState.revisedBidAmount) return;
    if (!canActFor(rtmState.originalFranchiseId) || rtmState.decision) return;
    if (cloud) { void rtmAction("decline"); return; }
    if (role === "team_owner") return finishDemoRtm("decline");
    addLog(
      "rtm",
      `${rtmState.originalFranchiseName} declined to match PKR ${(rtmState.revisedBidAmount / 10000000).toFixed(2)} Cr. Sold to ${rtmState.highestBidderFranchiseName}!`,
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

  const cancelRtm = () => {
    if (role !== "admin") return;
    if (!rtmState) return;
    const current = players.find((p) => p.id === rtmState.playerId);
    if (current) {
      completePlayerSale(current, rtmState.highestBidderFranchiseId, rtmState.initialBidAmount, false);
    }
  };

  const goToPreviousPlayer = () => {
    if (role !== "admin") return;
    if (currentPlayerIndex > 0) {
      let prevIdx = currentPlayerIndex - 1;
      while (prevIdx >= 0 && players[prevIdx].status !== "upcoming") prevIdx--;
      if (prevIdx < 0) return;
      const duration = settings.defaultTimerSeconds || 30;
      const isLive = auctionStatus === "Live";
      const expiresAt = isLive ? Date.now() + duration * 1000 : null;
      setCurrentBids([]);
      setFranchiseStatuses({});
      setTimer(duration);
      setTimerExpiresAt(expiresAt);
      setIsTimerRunning(isLive);
      setCurrentPlayerIndex(prevIdx);
      setRtmState(null);
      lastFinalizedIdxRef.current = null;
      markChanged();
    }
  };

  const selectPlayerForAuction = (playerId: string) => {
    if (role !== "admin") return;
    const idx = players.findIndex((p) => p.id === playerId && p.status === "upcoming");
    if (idx !== -1) {
      const duration = settings.defaultTimerSeconds || 30;
      const isLive = auctionStatus === "Live";
      const expiresAt = isLive ? Date.now() + duration * 1000 : null;
      setCurrentBids([]);
      setFranchiseStatuses({});
      setTimer(duration);
      setTimerExpiresAt(expiresAt);
      setIsTimerRunning(isLive);
      setCurrentPlayerIndex(idx);
      setRtmState(null);
      lastFinalizedIdxRef.current = null;
      markChanged();
    }
  };

  // Master Synchronized Timer Tick (Wall-Clock Epoch Based)
  useEffect(() => {
    if (auctionStatus === "Live" && isTimerRunning) {
      let lastSecond = -1;
      const interval = setInterval(() => {
        if (!timerExpiresAt) return;
        const now = Date.now();
        const remaining = Math.max(0, Math.ceil((timerExpiresAt - now - clockOffset) / 1000));
        if (remaining === lastSecond) return;
        lastSecond = remaining;
        setTimer(remaining);

        if (remaining <= 5 && remaining > 0) {
          soundEngine.playTickSound(true);
        } else if (remaining % 5 === 0 && remaining > 0) {
          soundEngine.playTickSound(false);
        }

        if (!cloud && role === "admin" && remaining <= 0) {
          if (lastFinalizedIdxRef.current !== currentPlayerIndex) {
            lastFinalizedIdxRef.current = currentPlayerIndex;
            setIsTimerRunning(false);
            setTimerExpiresAt(null);
            finalizePlayer();
          }
        }
      }, 250);

      return () => clearInterval(interval);
    }
  }, [auctionStatus, isTimerRunning, timerExpiresAt, currentPlayerIndex, finalizePlayer, clockOffset, role, cloud]);

  // Real-time automatic skip/out rule check
  useEffect(() => {
    if (cloud || role !== "admin" || auctionStatus !== "Live" || !isTimerRunning || !currentPlayer) return;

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
      if (settings.autoSellOnAllOut) {
        finalizePlayer();
      }
    }
  }, [franchiseStatuses, auctionStatus, isTimerRunning, highestBid, currentPlayer, franchises, players, settings.autoSellOnAllOut, finalizePlayer]);

  // Place a Bid
  const placeBid = async (franchiseIdParam?: string, customAmount?: number): Promise<ActionResult> => {
    const biddingFranchiseId = franchiseIdParam || authenticatedFranchiseId;
    if (!canActFor(biddingFranchiseId) || !isTimerRunning || rtmState) {
      return { success: false, message: "Bidding is unavailable for this team." };
    }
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
    const minIncrement = currentAmount ? getNextMinimumIncrement(currentAmount) : 0;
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
      6000000, settings
    );

    if (!validation.valid) {
      return { success: false, message: validation.reason || "Bid is invalid." };
    }

    if (cloud) {
      const result = await teamAction("bid", { franchiseId: franchise.id, playerId: currentPlayer.id, amount: proposedAmount });
      if (!result.success) return result;
      soundEngine.playBidSound();
      return { success: true, message: `Bid accepted for ${franchise.name}.` };
    }
    const newBid: Bid = {
      id: `bid-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      playerId: currentPlayer.id,
      franchiseId: franchise.id,
      franchiseName: franchise.name,
      amount: proposedAmount,
      timestamp: Date.now(),
    };

    if (highestBid && highestBid.franchiseId !== biddingFranchiseId) {
      soundEngine.playOutbidSound();
    } else {
      soundEngine.playBidSound();
    }

    // Timer expiration check: Do not allow expired bids
    const currentRemaining = timerExpiresAt ? Math.max(0, Math.ceil((timerExpiresAt - Date.now()) / 1000)) : timer;
    if (currentRemaining <= 0 && isTimerRunning) {
      return { success: false, message: "Countdown timer has expired for this player. No late bids allowed." };
    }

    // Match the configured late-bid window.
    const newTimerVal = Math.max(currentRemaining, settings.timerResetSeconds);
    const newExpiresAt = Math.max(timerExpiresAt ?? 0,Date.now()+settings.timerResetSeconds*1000);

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

    addLog("bid", `${franchise.name} placed bid of PKR ${(proposedAmount / 10000000).toFixed(2)} Cr`, {
      playerId: currentPlayer.id,
      playerName: currentPlayer.name,
      franchiseId: franchise.id,
      franchiseName: franchise.name,
      amount: proposedAmount,
    });

    markChanged();

    return { success: true, message: `Bid of PKR ${(proposedAmount / 10000000).toFixed(2)} Cr accepted for ${franchise.name}!` };
  };

  const changeStatus = (action: "skip" | "out", id = authenticatedFranchiseId) => {
    if (!id || !canActFor(id) || auctionStatus !== "Live" || !isTimerRunning || !currentPlayer ||
        highestBid?.franchiseId === id || franchiseStatuses[id] === "out" || rtmState) return;
    if (cloud) { void teamAction(action, { franchiseId: id, playerId: currentPlayer.id }); return; }
    setFranchiseStatuses(prev => ({ ...prev, [id]: action === "skip" ? "skipped" : "out" }));
    addLog(action, `${id.toUpperCase()} · ${action} · ${currentPlayer.name}`, { franchiseId: id });
    markChanged();
  };
  const skipCurrentPlayer = (id?: string) => changeStatus("skip", id);
  const outCurrentPlayer = (id?: string) => changeStatus("out", id);

  const toggleBotBidding = () => {
    if (role !== "admin") return;
    setSettings((prev) => {
      const updated = { ...prev, botBiddingEnabled: !prev.botBiddingEnabled };
      markChanged();
      return updated;
    });
  };

  // --- Automated Bot Bidding Engine (Only Islamabad United is manual, 7 other franchises automated) ---
  const botBiddingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (
      cloud || role !== "admin" || auctionStatus !== "Live" ||
      !isTimerRunning ||
      settings.botBiddingEnabled === false ||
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

    // Do not bid if timer is about to run out (< 3 seconds)
    if (timer <= 3) return;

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

        const minInc = highestBid ? getNextMinimumIncrement(highestBid.amount) : 0;
        const proposed = highestBid ? highestBid.amount + minInc : currentPlayer.basePrice;
        const slotsNeeded = Math.max(0, f.minSquadSize - squad.length - 1);
        const reserveBudget = slotsNeeded * 6000000;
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
    settings.manualFranchiseId,
    rtmState,
    currentPlayer,
    currentPlayerIndex,
    highestBid,
    franchises,
    franchiseStatuses,
    players,
    role,
  ]);

  // --- Automatic RTM 30-Second Countdown & Auto-Decline Engine ---
  useEffect(() => {
    if (cloud || role !== "admin" || !rtmState?.active || !currentPlayer) return;
    if (rtmState.decision) {
      const match = rtmState.decision === "match";
      completePlayerSale(currentPlayer, match ? rtmState.originalFranchiseId : rtmState.highestBidderFranchiseId,
        rtmState.revisedBidAmount ?? rtmState.initialBidAmount, match);
      return;
    }

    // Check 30-second expiry every 500ms
    const expiryInterval = setInterval(() => {
      if (!rtmState.expiresAt) return;
      const now = Date.now();
      if (now >= rtmState.expiresAt) {
        clearInterval(expiryInterval);
        if (rtmState.stage === "awaiting_raise") {
          completePlayerSale(currentPlayer, rtmState.highestBidderFranchiseId, rtmState.initialBidAmount, false);
        } else if (rtmState.stage === "prompt_rtm") {
          addLog("rtm", `RTM 30-second timer expired without response. Auto-declined!`);
          declineRtmInitial();
        } else if (rtmState.stage === "rtm_decision") {
          addLog("rtm", `RTM final decision 30-second timer expired without response. Auto-declined!`);
          declineRtmFinal();
        }
      }
    }, 500);

    // If the original franchise is a BOT (not Islamabad United), simulate bot decision within 3.5s
    const manualTeamId = settings.manualFranchiseId || "iu";
    let botRtmTimeout: NodeJS.Timeout | null = null;

    const respondingId = rtmState.stage === "awaiting_raise" ? rtmState.highestBidderFranchiseId : rtmState.originalFranchiseId;
    if (settings.botBiddingEnabled && !franchises.find(f => f.id === respondingId)?.isClaimed) {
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
          const minInc = getNextMinimumIncrement(rtmState.initialBidAmount);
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
      clearInterval(expiryInterval);
      if (botRtmTimeout) clearTimeout(botRtmTimeout);
    };
  }, [
    rtmState,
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
    if (role !== "admin" || currentBids.length || rtmState) return;
    const upcoming = players.filter((p) => p.status === "upcoming");
    for (let i = upcoming.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
    }
    let uIdx = 0;
    const updatedPlayers = players.map((p) => (p.status === "upcoming" ? upcoming[uIdx++] : p));
    setPlayers(updatedPlayers);
    addLog("admin", "Upcoming player pool order randomized (Pot Draw Order).");
    markChanged();
  };

  const nominate = (id: string, selected: boolean) => {
    const team = authenticatedFranchiseId;
    if (!team || role !== "team_owner" || auctionStatus !== "Completed" || settings.reEnterUnsoldRule !== "selected") return;
    if (cloud) { void teamAction("nominate", {franchiseId: team, playerId: id, selected}); return; }
    const ids = new Set(nominations[team]);
    selected ? ids.add(id) : ids.delete(id);
    setNominations({...nominations, [team]: Array.from(ids)});
    markChanged();
  };

  const reEnterUnsoldPlayers = (selectedPlayerIds?: string[], discountPercent: number = 0) => {
    if (role !== "admin" || auctionStatus !== "Completed" || settings.reEnterUnsoldRule === "none" ||
        !players.some(p => p.status === "unsold" && (!selectedPlayerIds || selectedPlayerIds.includes(p.id)))) return;
    if (settings.reEnterUnsoldRule === "selected" && !selectedPlayerIds?.length) return;
    setNominations({});
    const updatedPlayers = players.map((p) => {
      const shouldReEnter =
        p.status === "unsold" &&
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

    const firstUpcoming = updatedPlayers.findIndex((p) => p.status === "upcoming");
    const newIdx = firstUpcoming !== -1 ? firstUpcoming : 0;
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
    soundEngine.speakAnnouncement(`Accelerated auction round has begun for unsold players!`);

    markChanged();
  };

  const cancelSchedule = () => {
    if (role !== "admin" || auctionStatus !== "Scheduled") return;
    setAuctionStatus("Ready");
    setSettings({...settings, scheduledStartTime: ""});
    markChanged();
  };

  useEffect(() => {
    if (cloud || auctionStatus !== "Scheduled" || role !== "admin" || !settings.scheduledStartTime) return;
    const at = Date.parse(settings.scheduledStartTime);
    const job = setInterval(() => {
      if (Date.now() < at) return;
      clearInterval(job);
      setAuctionStatus("Live");
      setTimerExpiresAt(Date.now() + settings.defaultTimerSeconds * 1000);
      setIsTimerRunning(true);
      markChanged();
    },250);
    return () => clearInterval(job);
  }, [auctionStatus, role, cloud, settings, markChanged]);

  const startAuction = () => schedule("");
  const schedule = (iso: string) => {
    if (role !== "admin") return;
    if (["Scheduled","Live","Completed"].includes(auctionStatus) || rtmState) return;
    if (auctionStatus === "Paused") return resumeAuction();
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
    const duration = settings.defaultTimerSeconds || 30;
    const expiresAt = Date.now() + duration * 1000;
    const first = currentPool.findIndex(p => p.status === "upcoming");
    if (first === -1) return setSyncError("Add an upcoming player first.");
    setCurrentPlayerIndex(first);
    setCurrentBids([]);
    setFranchiseStatuses({});
    if (iso && !(Date.parse(iso) > Date.now() + clockOffset)) return setSyncError("Choose a future start time.");
    setSettings({...settings, scheduledStartTime: iso});
    setAuctionStatus(iso ? "Scheduled" : "Live");
    setIsTimerRunning(!iso);
    setTimer(duration);
    setTimerExpiresAt(iso ? null : expiresAt);
    lastFinalizedIdxRef.current = null;
    addLog("start", iso ? "Scheduled for " + iso : "Auction started");
    if (!iso) soundEngine.speakAnnouncement("The PSL Mock Auction is now live! Bidding has commenced.");

    markChanged();
  };

  const pauseAuction = () => {
    if (role !== "admin") return;
    if (auctionStatus !== "Live" || !isTimerRunning || rtmState) return;
    setAuctionStatus("Paused");
    setIsTimerRunning(false);
    setTimerExpiresAt(null);
    addLog("pause", "Auction paused by administrator.");
    markChanged();
  };

  const resumeAuction = () => {
    if (role !== "admin") return;
    if (auctionStatus !== "Paused" || rtmState) return;
    const duration = timer > 0 ? timer : settings.defaultTimerSeconds || 30;
    const expiresAt = Date.now() + duration * 1000;
    setAuctionStatus("Live");
    setIsTimerRunning(true);
    setTimer(duration);
    setTimerExpiresAt(expiresAt);
    lastFinalizedIdxRef.current = null;
    addLog("resume", "Auction resumed.");
    markChanged();
  };

  const startRoundTwo = () => reEnterUnsoldPlayers(undefined, settings.unsoldDiscountPercent);

  const setPool = (list: Player[]) => {
    if (role !== "admin" || auctionStatus !== "Ready" || !list.length) return;
    const retained = players.filter(p => p.status !== "upcoming");
    const keys = new Set(retained.map(p => p.name.trim().toLowerCase()));
    const ids = new Set(retained.map(p => p.id));
    const next = list.filter(p => {
      const key = p.name.trim().toLowerCase();
      if (p.status !== "upcoming" || !key || keys.has(key) || ids.has(p.id)) return false;
      keys.add(key);
      ids.add(p.id);
      return true;
    });
    setPlayers([...next, ...retained]);
    setCurrentPlayerIndex(0);
    addLog("admin", next.length + " players queued");
    markChanged();
  };

  const resetAuction = () => {
    if (role !== "admin") return;
    setAnnouncementOverlay(null);
    setFranchises(INITIAL_FRANCHISES.map(team => ({
      ...team, isClaimed:franchises.find(f=>f.id===team.id)?.isClaimed,
      ownerName:franchises.find(f=>f.id===team.id)?.ownerName??"", initialPurse: settings.totalPursePerTeam, remainingPurse: settings.totalPursePerTeam,
      minSquadSize: settings.minSquadSize, maxSquadSize: settings.maxSquadSize,
      rtmCardsLeft: settings.rtmCardsPerFranchise, initialRtmCards: settings.rtmCardsPerFranchise,
    })));
    setPlayers(INITIAL_PLAYERS);
    setNominations({});
    setSettings({...settings,scheduledStartTime:""});
    setCurrentPlayerIndex(0);
    setCurrentBids([]);
    setFranchiseStatuses({});
    setTimer(settings.defaultTimerSeconds);
    setTimerExpiresAt(null);
    setIsTimerRunning(false);
    setAuctionStatus("Ready");
    setEventLogs([]);
    setTradeOffers([]);
    setWatchlists([]);
    setRtmState(null);
    lastFinalizedIdxRef.current = null;
    markChanged();
  };

  const addPlayer = (newPlayer: Partial<Player>) => {
    if (role !== "admin") return;
    const id = `p-${Date.now()}`;
    const p: Player = {
      id,
      name: newPlayer.name || "Unknown Player",
      photoUrl: newPlayer.photoUrl || "",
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
      isUnder23: newPlayer.isUnder23 || (newPlayer.age ? newPlayer.age < 23 : false),
      isUncapped: newPlayer.isUncapped || false,
      stats: newPlayer.stats,
    };
    const updatedPlayers = [...players, p];
    setPlayers(updatedPlayers);
    addLog("admin", `New player added: ${p.name} (${p.category})`);
    markChanged();
  };

  const importPlayersList = (newPlayers: Player[]) => {
    if (role !== "admin") return;
    const ids = new Set(players.map(player => player.id));
    const additions = newPlayers.filter(player => !ids.has(player.id) && ids.add(player.id));
    const updatedPlayers = [...players, ...additions];
    setPlayers(updatedPlayers);
    addLog("admin", `Successfully imported ${additions.length} players into auction database.`);
    markChanged();
  };

  const retainPlayer = (franchiseId: string, playerId: string, price: number) => {
    if (!canRetain || players.filter(p => p.isRetained && p.soldToFranchiseId === franchiseId).length >= settings.maxRetentions) return;
    const franchise = franchises.find((f) => f.id === franchiseId);
    const player = players.find((p) => p.id === playerId);
    if (!franchise || !player || player.status !== "upcoming" || !Number.isSafeInteger(price) ||
        price <= 0 || price > franchise.remainingPurse || franchise.squadCount >= settings.maxSquadSize) return;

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

    markChanged();
  };

  const directSignPlayer = (franchiseId: string, playerId: string, price: number) => {
    if (role !== "admin" || !["Ready", "Draft", "Configuration"].includes(auctionStatus)) return;
    const franchise = franchises.find((f) => f.id === franchiseId);
    const player = players.find((p) => p.id === playerId);
    if (!franchise || !player?.isOverseas || player.status !== "upcoming" ||
      players.filter(p=>p.isDirectSigning && p.soldToFranchiseId===franchiseId).length >= settings.maxDirectForeignSignings)
      return setSyncError("Check the direct signing limit and player availability.");
    const allowed = validateBid(price,{...player,basePrice:1},franchise,null,players,settings.minSquadSize,settings.maxSquadSize,6000000,settings);
    if (!allowed.valid) return setSyncError(allowed.reason || "Signing unavailable.");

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

    markChanged();
  };

  const canRetain = role === "admin" && settings.allowRetentions !== false &&
    ["Draft", "Configuration", "Ready"].includes(auctionStatus);

  // Apply Official PSL 11 Core Retentions to all 8 Franchises
  const applyOfficialPsl11Retentions = (): { count: number; totalPurseSpent: number } => {
    if (!canRetain) return { count: 0, totalPurseSpent: 0 };
    let count = 0;
    let totalPurseSpent = 0;

    const updatedFranchises = [...franchises];
    let updatedPlayers = [...players];

    Object.entries(PSL_11_SQUADS).forEach(([franchiseId, squad]) => {
      const corePlayers = squad.filter((p) => p.isOfficialCoreRetention);
      corePlayers.forEach((corePlayer) => {
        const team = updatedFranchises.find(f => f.id === franchiseId);
        if (!team || team.remainingPurse < corePlayer.pricePKR || team.squadCount >= settings.maxSquadSize ||
            updatedPlayers.filter(p => p.isRetained && p.soldToFranchiseId === franchiseId).length >= settings.maxRetentions ||
            updatedPlayers.some(p => p.status !== "upcoming" && p.name.trim().toLowerCase() === corePlayer.name.trim().toLowerCase())) return;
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
            photoUrl: corePlayer.photoUrl || "",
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
    soundEngine.playSoldFanfare();

    markChanged();

    return { count, totalPurseSpent };
  };

  // Retain a single PSL 11 squad player for a specific franchise
  const retainPsl11SquadPlayer = (franchiseId: string, pslPlayer: Psl11SquadPlayer) => {
    if (role !== "admin") return;
    const franchise = franchises.find((f) => f.id === franchiseId);
    if (!canRetain || !franchise || franchise.squadCount >= settings.maxSquadSize ||
        players.filter(p => p.isRetained && p.soldToFranchiseId === franchiseId).length >= settings.maxRetentions ||
        players.some(p => p.status !== "upcoming" && p.name.trim().toLowerCase() === pslPlayer.name.trim().toLowerCase())) return;

    const candidate = players.find(p=>p.name.toLowerCase()===pslPlayer.name.toLowerCase()) ??
      INITIAL_PLAYERS.find(p=>p.id===pslPlayer.id);
    if (!candidate) return;
    const allowed = validateBid(pslPlayer.pricePKR,{...candidate,basePrice:1},franchise,null,players,
      settings.minSquadSize,settings.maxSquadSize,6000000,settings);
    if (!allowed.valid) return setSyncError(allowed.reason || "Retention unavailable.");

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
        photoUrl: pslPlayer.photoUrl || "",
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
      `${franchise.name} retained PSL 11 star ${pslPlayer.name} for PKR ${(pslPlayer.pricePKR / 10000000).toFixed(2)} Cr.`,
      {
        franchiseId,
        franchiseName: franchise.name,
        playerName: pslPlayer.name,
        amount: pslPlayer.pricePKR,
      }
    );

    markChanged();
  };

  const toggleWatchlist = (
    franchiseId: string,
    playerId: string,
    maxBid?: number,
    notes?: string,
    priority: 'High' | 'Medium' | 'Low' = 'Medium'
  ) => {
    if (role !== "team_owner" || franchiseId !== authenticatedFranchiseId) return;
    const own = watchlists.filter(item => item.franchiseId === franchiseId);
    const next = own.some(item => item.playerId === playerId)
      ? own.filter(item => item.playerId !== playerId)
      : [...own, { franchiseId, playerId, maxIntendedBid: maxBid, notes, priority, addedAt: Date.now() }];
    if (!cloud) {
      sessionStorage.setItem("wishlist-" + franchiseId, JSON.stringify(next));
      return setWatchlists(next);
    }
    if (!watchlistReady) return setSyncError("Watchlist is loading. Please retry.");
    setWatchlistReady(false);
    const version = authVersion.current;
    void getSupabase()?.rpc("psl_save_my_watchlist", { p_watchlist: next }).then(({ error }) => {
      if (version !== authVersion.current) return;
      setWatchlistReady(true);
      if (error) setSyncError(error.message);
      else setWatchlists(next);
    });
  };

  const savePlayingXI = (franchiseId: string, playerIds: string[], captainId?: string, viceCaptainId?: string) => {
    const lineup = players.filter(p => p.soldToFranchiseId === franchiseId && playerIds.includes(p.id));
    if (!canActFor(franchiseId) || playerIds.length !== 11 || !validatePlayingXI(lineup, settings).valid ||
        (captainId && (!playerIds.includes(captainId) || captainId === viceCaptainId)) ||
        (viceCaptainId && !playerIds.includes(viceCaptainId))) return;
    const selection = { playingXI: playerIds, captainId, viceCaptainId };
    if (cloud) { void teamAction("lineup", { franchiseId, ...selection }); return; }
    setFranchises(franchises.map(f => f.id === franchiseId ? { ...f, ...selection } : f));
    markChanged();
  };

  const validTrade = (offer: Omit<TradeOffer, "id" | "createdAt" | "status">) => {
    const from = franchises.find(f => f.id === offer.fromFranchiseId);
    const to = franchises.find(f => f.id === offer.toFranchiseId);
    const cash = offer.offeredCash ?? 0;
    if (!from || !to || from === to || !Number.isSafeInteger(cash) || cash < 0 ||
        cash > from.remainingPurse || !tradesOpen(auctionStatus, settings)) return false;
    const outgoing = players.find(p => p.id === offer.offeredPlayerId && p.soldToFranchiseId === from.id);
    const incoming = players.find(p => p.id === offer.requestedPlayerId && p.soldToFranchiseId === to.id);
    if (!outgoing || !incoming) return false;
    return [from, to].every(team => {
      const squad = players.filter(p => p.soldToFranchiseId === team.id && p !== outgoing && p !== incoming);
      squad.push(team === from ? incoming : outgoing);
      const reserve = Math.max(0, settings.minSquadSize - squad.length) * 6000000;
      return team.remainingPurse + (team === from ? -cash : cash) >= reserve &&
        squad.filter(p => p.isOverseas).length <= (settings.maxOverseas ?? getMaxOverseasForSquadSize(squad.length)) &&
        squad.filter(p=>p.isUnder23 && p.isUncapped).length + settings.maxSquadSize - squad.length >= settings.minUncappedU23Squad &&
        squad.filter(p=>p.category==="Emerging").length + settings.maxSquadSize - squad.length >= (settings.minEmerging??0);
    });
  };

  const proposeTrade = async (offer: Omit<TradeOffer, "id" | "createdAt" | "status">) => {
    if (role !== "team_owner" || authenticatedFranchiseId !== offer.fromFranchiseId || !validTrade(offer)) {
      setSyncError("Check the trade window, players, purse and overseas limit.");
      return false;
    }
    if (cloud) return (await teamAction("propose", { ...offer, franchiseId: authenticatedFranchiseId })).success;
    setTradeOffers(prev => [{ ...offer, id: crypto.randomUUID(), createdAt: Date.now(), status: "pending" }, ...prev]);
    markChanged();
    return true;
  };

  const handleTradeAction = (tradeId: string, action: "accept" | "reject" | "admin_approve" | "cancel") => {
    const trade = tradeOffers.find(t => t.id === tradeId);
    if (!trade) return;
    if (role === "team_owner") {
      const actor = action === "cancel" ? trade.fromFranchiseId : trade.toFranchiseId;
      if (action === "admin_approve" || actor !== authenticatedFranchiseId || trade.status !== "pending") return;
      if (action === "accept" && !validTrade(trade)) return setSyncError("This trade is no longer valid.");
      if (cloud) { void teamAction(action, { franchiseId: actor, tradeId }); return; }
    } else if (role === "admin") {
      if (action === "admin_approve") {
        if (trade.status !== "accepted" || !validTrade(trade)) return setSyncError("This trade is not ready for approval.");
        const { fromFranchiseId: from, toFranchiseId: to, offeredCash = 0 } = trade;
        setPlayers(players.map(p => p.id === trade.offeredPlayerId ? { ...p, soldToFranchiseId: to } :
          p.id === trade.requestedPlayerId ? { ...p, soldToFranchiseId: from } : p));
        setFranchises(franchises.map(f => {
          if (f.id !== from && f.id !== to) return f;
          const lost = f.id === from ? trade.offeredPlayerId : trade.requestedPlayerId;
          return {
            ...f, remainingPurse: f.remainingPurse + (f.id === from ? -offeredCash : offeredCash),
            playingXI: f.playingXI?.filter(id => id !== lost),
            captainId: f.captainId === lost ? undefined : f.captainId,
            viceCaptainId: f.viceCaptainId === lost ? undefined : f.viceCaptainId,
          };
        }));
        addLog("trade", `Trade approved between ${from} and ${to}.`);
      } else if (action !== "reject" || !["pending", "accepted"].includes(trade.status)) return;
    } else return;
    const statuses = { accept: "accepted", reject: "rejected", cancel: "cancelled", admin_approve: "approved_by_admin" } as const;
    setTradeOffers(tradeOffers.map(t => t.id === tradeId ? { ...t, status: statuses[action] } : t));
    markChanged();
  };

  const updateSettings = (newSettings: Partial<AuctionSettings>) => {
    if (role !== "admin" || auctionStatus !== "Ready") return false;
    const updated = { ...settings, ...newSettings };
    const delta = updated.totalPursePerTeam - settings.totalPursePerTeam;
    const cards = updated.rtmCardsPerFranchise - settings.rtmCardsPerFranchise;
    if ([updated.defaultTimerSeconds,updated.timerResetSeconds,updated.minSquadSize,updated.maxSquadSize,updated.totalPursePerTeam,updated.rtmCardsPerFranchise,updated.minEmerging ?? 0,updated.maxOverseas ?? 0,updated.minUncappedU23Squad,updated.minUncappedU23PlayingXI,updated.maxRetentions].some(n => !Number.isSafeInteger(n) || n < 0)
        || Math.max(updated.minUncappedU23Squad,updated.minEmerging ?? 0) > updated.maxSquadSize
        || updated.minOverseasPlayingXI > updated.maxOverseasPlayingXI
        || (updated.maxOverseas ?? 7) < updated.minOverseasPlayingXI
        || !Number.isSafeInteger(updated.maxDirectForeignSignings) || updated.maxDirectForeignSignings < 0
        || !updated.name.trim() || !updated.roomCode.trim()
        || updated.minUncappedU23PlayingXI > 11 || updated.defaultTimerSeconds < 1 || updated.minSquadSize < 1 || updated.maxSquadSize < updated.minSquadSize ||
        updated.totalPursePerTeam <= 0 || updated.rtmCardsPerFranchise < 0 ||
        franchises.some(f => players.filter(p=>p.soldToFranchiseId===f.id && p.isOverseas).length > (updated.maxOverseas??7) ||
          f.remainingPurse + delta < 0 || f.squadCount > updated.maxSquadSize ||
          (f.rtmCardsLeft ?? settings.rtmCardsPerFranchise) + cards < 0)) {
      setSyncError("Check the timer, squad sizes, spent purse and RTM cards.");
      return false;
    }
    setFranchises(franchises.map(f => ({
      ...f, initialPurse: f.initialPurse + delta, remainingPurse: f.remainingPurse + delta,
      minSquadSize: updated.minSquadSize, maxSquadSize: updated.maxSquadSize,
      initialRtmCards: updated.rtmCardsPerFranchise,
      rtmCardsLeft: (f.rtmCardsLeft ?? settings.rtmCardsPerFranchise) + cards,
    })));
    setRulePresetState(updated.rulePreset);
    setSettings(updated);
    addLog("admin", "Auction settings modified.");
    markChanged();
    return true;
  };

  return (
    <AuctionContext.Provider
      value={{
        role, clockOffset, nominations, nominate, schedule, cancelSchedule, demoHost, setPool,
        accountEmail,
        authenticatedFranchiseId,
        activeFranchise,
        loginWithAccount,
        sendPasswordReset,
        joinTeam,
        issueFranchiseInvite,
        logoutToSpectator,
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
        watchlists: role === "team_owner" ? watchlists : [],
        tradeOffers,
        eventLogs,
        rtmState,
        exerciseRtm,
        declineRtmInitial,
        submitRtmRaise,
        acceptRtmFinal,
        declineRtmFinal,
        cancelRtm,
        shuffleUpcomingPlayers,
        reEnterUnsoldPlayers,
        startAuction,
        pauseAuction,
        resumeAuction,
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
        savePlayingXI,
        proposeTrade,
        handleTradeAction,
        updateSettings,
        toggleBotBidding,
        botBiddingEnabled: Boolean(settings.botBiddingEnabled),
        isCloudConnected,

        messages: role === "spectator" ? messages.filter(m => m.channel === "spectators") : messages,
        sendMessage,
        deleteMessage,
        announcementOverlay,
        dismissAnnouncementOverlay,
        themeMode,
        toggleThemeMode,
        adminUser,
        addNewPlayerDuringAuction,
      }}
    >
      {syncError && (
        <div role="alert" className="fixed top-3 left-1/2 -translate-x-1/2 z-[200] rounded-xl bg-red-900 text-white px-4 py-3 text-sm">
          {syncError} <button className="ml-3 underline" onClick={() => setSyncError("")}>Dismiss</button>
        </div>
      )}
      {path === "/" || (authReady && roomReady) ? children : (
        <div className="p-6 text-center">
          {syncError ? <button onClick={() => window.location.reload()}>Retry connection</button> : "Loading auction…"}
        </div>
      )}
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

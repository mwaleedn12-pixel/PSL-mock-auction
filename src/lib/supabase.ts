import { createClient, SupabaseClient, RealtimeChannel } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
// Other installations opt in after installing the schema. The original room
// stays on its existing RPCs until its auctioneer finishes the session.
const roomsFlag = process.env.NEXT_PUBLIC_ISOLATED_ROOMS;
export const multiRoomEnabled = roomsFlag === "true" ||
  (roomsFlag !== "false" && supabaseUrl?.replace(/\/$/, "") === "https://aynlzotujgogsodepsgd.supabase.co");
function selectedRoom(){
  if(typeof window==="undefined")return "";
  const url=new URL(window.location.href);
  const spectator=url.searchParams.get("role")==="spectator";
  if(url.searchParams.get("legacy")==="1" || (url.pathname==="/join" && !url.searchParams.has("auction") && url.hash.includes("invite="))){
    try{sessionStorage.removeItem("hd.room")}catch{}
    return "";
  }
  if(spectator && !url.searchParams.has("rooms")) return "";
  let cached="";
  try{cached=sessionStorage.getItem("hd.room")||""}catch{}
  const value=url.searchParams.get("auction") || (spectator ? "" : cached);
  if(!/^[a-f0-9-]{36}$/i.test(value))return "";
  if(!spectator)try{sessionStorage.setItem("hd.room",value)}catch{}
  return value;
}
const selected = multiRoomEnabled ? selectedRoom() : "";
export const scoped = !!selected;
export const DEFAULT_ROOM_ID = selected || "psl12-main";
export function visitRoom(id:string,owner=false){
  sessionStorage.setItem("hd.room",id);
  location.assign(owner?"/auction?auction="+encodeURIComponent(id)+"#squad":"/admin?auction="+encodeURIComponent(id)+"#"+id);
}
export async function originalProfile(client:SupabaseClient,userId:string){
  const profile=await client.from("psl_user_roles").select("role,franchise_id,display_name").eq("user_id",userId).maybeSingle();
  if(!multiRoomEnabled || profile.error || profile.data || typeof location==="undefined" ||
      location.pathname==="/join" || new URLSearchParams(location.search).get("role")==="spectator")return profile;
  const seat=await client.from("hd_seats").select("room_id").eq("user_id",userId)
    .eq("role","team_owner").order("joined",{ascending:false}).limit(1).maybeSingle();
  if(seat.error)return {data:null,error:seat.error};
  if(seat.data)visitRoom(seat.data.room_id,true);
  return profile;
}
export async function scopedProfile(client:SupabaseClient,userId:string) {
  const {data,error}=await client.from("hd_seats").select("role,franchise_id,display_name,room_id")
    .eq("user_id",userId).order("joined",{ascending:false});
  if(error)return {data:null,error};
  const current=data.find(s=>s.room_id===DEFAULT_ROOM_ID);
  if(current)return {data:current,error:null};
  const result=await client.from("psl_user_roles").select("role,franchise_id,display_name").eq("user_id",userId).maybeSingle();
  if(result.data?.role==="admin" && (!DEFAULT_ROOM_ID || location.pathname==="/admin" || location.pathname==="/")){
    if(DEFAULT_ROOM_ID && !current && location.pathname!=="/join"){
      sessionStorage.removeItem("hd.room");
      location.replace("/admin");
    }
    return result;
  }
  if(data.length && location.pathname!=="/join"){
    visitRoom(data[0].room_id,data[0].role==="team_owner");
  }
  return {data:null,error:result.error};
}

export const isSupabaseConfigured = (): boolean => {
  return Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
      supabaseUrl.startsWith("http") &&
      !supabaseUrl.includes("your-project-id")
  );
};

// Keep OTP recovery separate from the auction session. Verifying a code must
// not sign the rest of the browser into the auction before the reset is done.
export function createRecoveryClient() {
  if (!isSupabaseConfigured()) return null;
  return createClient(supabaseUrl!, supabaseAnonKey!, {
    auth: {
      storageKey: "hammerdown-recovery",
      persistSession: false,
      detectSessionInUrl: false,
      autoRefreshToken: false,
    },
  });
}

let supabaseInstance: SupabaseClient | null = null;

export const getSupabase = (): SupabaseClient | null => {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!supabaseInstance) {
    try {
      supabaseInstance = createClient(supabaseUrl!, supabaseAnonKey!, {
        ...(scoped ? {global:{headers:{"x-hd-room":DEFAULT_ROOM_ID}}}:{}),
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
        realtime: {
          params: {
            eventsPerSecond: 20,
          },
        },
      });
    } catch (err) {
      console.warn("Failed to initialize Supabase client:", err);
      return null;
    }
  }
  return supabaseInstance;
};

export function roomRow(row:{state:Record<string,unknown>;revision?:number}){
  return scoped ? {...row.state,revision:row.revision} : row.state;
}

/**
 * Fetch remote auction room state from Supabase
 */
export async function fetchRemoteAuctionState(roomId: string = DEFAULT_ROOM_ID, onError?:()=>void): Promise<Record<string, unknown> | null> {
  const client = getSupabase();
  if (!client || !roomId) return null;

  try {
    const { data, error } = await client
      .from(scoped ? "hd_rooms" : "psl_auction_rooms")
      .select(scoped ? "state,revision" : "state,updated_at")
      .eq("room_id", roomId)
      .maybeSingle();

    if (error) {
      onError?.();
      console.warn("Supabase fetchRemoteAuctionState warning:", error.message);
      return null;
    }

    if (data && data.state) {
      return roomRow(data);
    }
  } catch (err) {
    onError?.();
    console.warn("Supabase fetch error:", err);
  }

  return null;
}

/**
 * Upsert remote auction room state to Supabase
 */
export async function saveRemoteAuctionState(
  state: Record<string, unknown>,
  roomId: string = DEFAULT_ROOM_ID,
  expected?:number
): Promise<boolean> {
  const client = getSupabase();
  if (!client) return false;

  try {
    const { error } = await client.rpc(scoped ? "hd_save" : "psl_save_auction_state", {
      ...(scoped?{expected}:{}),
      p_room_id: roomId,
      p_state: state,
    });

    if (error) {
      console.warn("Supabase saveRemoteAuctionState warning:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Supabase save error:", err);
    return false;
  }
}

/**
 * Broadcast an auction event across all connected clients via Supabase Realtime
 */
export async function broadcastSupabaseEvent(
  channel: RealtimeChannel | null,
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (!channel) return;
  try {
    await channel.send({
      type: "broadcast",
      event: event,
      payload: payload,
    });
  } catch (err) {
    console.warn("Supabase broadcast error:", err);
  }
}

/**
 * Record an auction bid history entry in Supabase table
 */
export async function recordSupabaseBid(
  bid: {
    id: string;
    franchiseId: string;
    franchiseName: string;
    playerId: string;
    amount: number;
    timestamp: number;
  },
  roomId: string = DEFAULT_ROOM_ID
): Promise<void> {
  const client = getSupabase();
  if (!client || scoped) return;

  try {
    await client.from("psl_auction_bids").insert({
      id: bid.id,
      room_id: roomId,
      franchise_id: bid.franchiseId,
      franchise_name: bid.franchiseName,
      player_id: bid.playerId,
      amount: bid.amount,
      created_at: new Date(bid.timestamp).toISOString(),
    });
  } catch (err) {
    console.warn("Supabase record bid error:", err);
  }
}

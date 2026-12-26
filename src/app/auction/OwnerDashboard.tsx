import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Gavel, Shield } from "lucide-react";
import { TabRefresh } from "@/components/TabRefresh";
import { useAuction } from "@/context/AuctionContext";
import { iplTeams } from "@/data/ipl";
import { DEFAULT_ROOM_ID, getSupabase, multiRoomEnabled, scoped } from "@/lib/supabase";
import type { Franchise } from "@/types/auction";
import { colors, leagueMoney, roster, teamName, teams } from "../admin/model";
import { Badge, Crest } from "../admin/ui";

type Membership = { id: string; name: string; status: string; team: Franchise };
const originalRoom = "psl12-main";
const summary = "room_id,name:state->settings->>name,status:state->>auctionStatus,deleted:state->settings->>deleted";

// Only read memberships on this screen. The active room stays on its live subscription.
async function otherMemberships(): Promise<Membership[]> {
  const client = getSupabase();
  if (!client || !multiRoomEnabled) return [];
  const { data: { session }, error } = await client.auth.getSession();
  if (error || !session) throw Error("Session unavailable");
  const user = session.user.id;
  const seats = await client.from("hd_seats").select("room_id,franchise_id")
    .eq("user_id", user).eq("role", "team_owner").order("joined", { ascending: false });
  if (seats.error) throw seats.error;
  const ids = new Map<string,string>();
  for (const seat of seats.data) {
    if (seat.room_id !== DEFAULT_ROOM_ID && seat.franchise_id) ids.set(seat.room_id, seat.franchise_id);
  }
  const result: Membership[] = [];
  function include(row: { room_id:string; name:string; status:string; deleted:string | null }) {
    const team = [...teams, ...iplTeams].find(t => t.id === ids.get(row.room_id));
    if (team && row.name && row.deleted !== "true")
      result.push({id:row.room_id, name:row.name, status:row.status, team});
  }
  if (ids.size) {
    const rooms = await client.from("hd_rooms").select(summary).in("room_id", Array.from(ids.keys()));
    if (rooms.error) throw rooms.error;
    rooms.data.forEach(include);
  }
  if (scoped) {
    const seat = await client.from("psl_user_roles").select("franchise_id")
      .eq("user_id", user).eq("role", "team_owner").maybeSingle();
    if (seat.error) throw seat.error;
    if (seat.data?.franchise_id) {
      ids.set(originalRoom, seat.data.franchise_id);
      const legacy = await client.from("psl_auction_rooms").select(summary).eq("room_id", originalRoom);
      if (legacy.error) throw legacy.error;
      legacy.data.forEach(include);
    }
  }
  return result;
}

export function OwnerDashboard({ team }: { team: Franchise }) {
  const { settings, auctionStatus, refreshAuction, players } = useAuction();
  const [byTeam, setByTeam] = useState(false);
  const [others, setOthers] = useState<Membership[]>([]);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const load = useCallback(async () => {
    const id = ++request.current;
    try {
      const rows = await otherMemberships();
      if (request.current === id) {
        setOthers(rows);
        setFailed(false);
      }
    } catch {
      if (request.current === id) setFailed(true);
      throw Error("Could not load other auctions.");
    }
  }, []);
  useEffect(() => {
    void load().catch(() => {});
    return () => { request.current++; };
  }, [load]);
  const rows = [{id:DEFAULT_ROOM_ID, name:settings.name, status:auctionStatus, team}, ...others];
  return <section className="hd-owner-home" aria-label="Owner dashboard">
    <div className="ad-wrap">
      <div className="ad-grow">
        <small>Franchise owner</small>
        <h1>Welcome, <span>{team.ownerName || teamName(team)}</span></h1>
      </div>
      <TabRefresh label="Owner dashboard" reload={async () => {
        await Promise.all([refreshAuction(), load()]);
      }}/>
    </div>
    <nav className="ad-switch" aria-label="My dashboard">
      <button aria-pressed={!byTeam} onClick={() => setByTeam(false)}><Gavel/> My auctions</button>
      <button aria-pressed={byTeam} onClick={() => setByTeam(true)}><Shield/> My teams</button>
    </nav>
    <h2>{byTeam ? "Teams" : "Auctions"} <Badge>{rows.length}</Badge></h2>
    {failed && <p role="status" className="ad-note">Other auctions couldn’t load. Refresh to retry.</p>}
    {rows.map(row => {
      const current = row.id === DEFAULT_ROOM_ID;
      const url = current ? "" : row.id === originalRoom ? "/auction?legacy=1" : "/auction?auction=" + encodeURIComponent(row.id);
      return <a className="ad-auction ad-line hd-membership" key={row.id}
        href={url + (byTeam ? "#squad" : "#room")} style={colors(row.team)}>
        <Crest team={row.team}/>
        <div className="ad-grow">
          <strong>{byTeam ? teamName(row.team) : row.name}</strong>
          <span className="ad-wrap"><Badge>{row.status}</Badge>{byTeam ? row.name : teamName(row.team)}</span>
        </div>
        {current && <div className="hd-funds">
          <small>{roster(players, team).length} players · Purse left</small>
          <b>{leagueMoney(settings)(team.remainingPurse)}</b>
        </div>}
        <span className="ad-btn ad-go">{byTeam ? "My squad" : "Open room"} <ArrowRight/></span>
      </a>;
    })}
  </section>;
}

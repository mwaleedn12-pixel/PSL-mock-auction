import type { Player, AuctionSettings } from "@/types/auction";
import { catalogue } from "@/data/expandedPlayers";

export const SUPPORT = "support.hammerdown@gmail.com";
export const fields = {
  purse: ["Purse per team (Cr)", 10, 250],
  seconds: ["Bidding timer (seconds)", 10, 60],
  minimum: ["Minimum squad", 11, 25],
  maximum: ["Maximum squad", 11, 30],
  overseas: ["Overseas limit", 5, 15],
  uncapped: ["Uncapped minimum", 0, 10],
  retentions: ["Retention slots", 0, 12],
  rtm: ["RTM cards", 0, 10],
} as const;
export const options = {
  before:"Pre-auction trades", after:"Post-auction trades", auto:"Auto close bidding",
  prefill:"Start with the full catalogue",
};
export const baseline = {
  purse:45, seconds:30, minimum:16, maximum:20, overseas:7, uncapped:2,
  retentions:7, rtm:2, before:true, after:true, auto:true, prefill:false,
  players:[] as Player[], hidden:[] as string[],
};
export type Defaults = typeof baseline;
export function ruleDefaults(v:Defaults):Partial<AuctionSettings> {
  return {
    totalPursePerTeam:Math.round(v.purse*1e7), maxQualifyingPurse:Math.round(v.purse*1e7)+55e6,
    minSquadSize:v.minimum,maxSquadSize:v.maximum,maxOverseasSquad:v.overseas,
    minUncappedU23Squad:v.uncapped, maxRetentions:v.retentions,allowRetentions:v.retentions>0,
    maxSignings:Math.max(7,v.retentions),enableRTM:v.rtm>0,rtmCardsPerFranchise:v.rtm,
    defaultTimerSeconds:v.seconds,timerResetSeconds:v.seconds,autoCloseBidding:v.auto,
    allowTradesBeforeAuction:v.before,allowTradesAfterAuction:v.after,
  };
}

const awaitingPortrait=new Set(catalogue.filter(p=>!p.photoUrl).map(p=>p.id));

// Older snapshots keep their original positions for bids and sales. Filter
// the browsing and opening lists, never the underlying indexed room state.
export function visibleInAuction(p:Player, liveId?:string) {
  return p.id===liveId || !!p.soldToFranchiseId || !["upcoming","unsold"].includes(p.status) ||
    !!p.photoUrl || !awaitingPortrait.has(p.id);
}

// Apply manual visibility after resolving overrides. A new photo automatically
// releases a missing profile, but never overrides an explicit admin hide.
export function catalogueGroups(v:Defaults) {
  const excluded=new Set(v.hidden);
  const overrides=new Set(v.players.map(p=>p.id));
  const all=[...catalogue.filter(p=>!overrides.has(p.id)),...v.players].sort((a,b)=>a.name.localeCompare(b.name));
  const visible:Player[]=[], hidden:Player[]=[];
  for(const player of all){
    const held=excluded.has(player.id) || (awaitingPortrait.has(player.id) && !player.photoUrl);
    (held?hidden:visible).push(player);
  }
  return {all,visible,hidden};
}
export function platformCatalogue(v:Defaults) {
  return catalogueGroups(v).visible;
}

export function validateDefaults(v:Defaults) {
  if (!v || !Array.isArray(v.players) || !Array.isArray(v.hidden)) return "Invalid catalogue.";
  for(const k of Object.keys(fields) as (keyof typeof fields)[]){
    const [name,min,max]=fields[k];
    if(!Number.isFinite(v[k]) || v[k]<min || v[k]>max || (k!=="purse" && !Number.isInteger(v[k])))
      return name+" must be between "+min+" and "+max+".";
  }
  for(const k of Object.keys(options) as (keyof typeof options)[]) if(typeof v[k]!=="boolean")return "Invalid switch.";
  if(v.maximum<Math.max(v.minimum,v.overseas,v.retentions) || v.purse*1e7 < v.minimum*6e6)
    return "Check squad limits and reserve enough budget for the minimum squad.";
  const ids=new Map(catalogue.map(x=>[x.id,x]));
  if(v.hidden.some(id=>!ids.has(id)))return "Unknown catalogue entry.";
  const seen=new Set<string>();
  for(const p of v.players){
    if(!p)return "Invalid player.";
    const base=ids.get(p.id);
    if(base && !p.id.startsWith("psl-list-")){
      if(base.photoUrl || !p.photoUrl || Object.keys({...base,...p}).some(key=>
        key!=="photoUrl" && base[key as keyof Player]!==p[key as keyof Player]))return "Original profiles are protected.";
    }
    if((!base && !/^[\da-f-]{36}$/i.test(p.id)) || seen.has(p.id) ||
      typeof p.name!=="string" || !p.name.trim() || typeof p.nationality!=="string" || !p.nationality.trim() ||
      typeof p.photoUrl!=="string" || (p.photoUrl && p.photoUrl!==ids.get(p.id)?.photoUrl &&
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(p.photoUrl)) ||
      !["Batter","Bowler","All-Rounder","Wicketkeeper"].includes(p.primaryRole) ||
      p.soldToFranchiseId || p.status!=="upcoming" || ![6e6,11e6,22e6,42e6].includes(p.basePrice))
      return "Check player details or photo format.";
    seen.add(p.id);
  }
  const {all}=catalogueGroups(v);
  if(new Set(all.map(p=>(p.name.trim()+"|"+p.nationality.trim()).toLowerCase())).size!==all.length)
    return "A player with this name and country already exists.";
  return "";
}

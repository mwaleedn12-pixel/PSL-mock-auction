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

export function platformCatalogue(v:Defaults) {
  const exclude=new Set([...v.hidden,...v.players.map(p=>p.id)]);
  return [...catalogue.filter(p=>!exclude.has(p.id)),...v.players].sort((a,b)=>a.name.localeCompare(b.name));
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
    if(!p || !/^[\da-f-]{36}$|^psl-list-\d{3}$/i.test(p.id) || seen.has(p.id) ||
      (ids.has(p.id) && !p.id.startsWith("psl-list-")) ||
      typeof p.name!=="string" || !p.name.trim() || typeof p.nationality!=="string" || !p.nationality.trim() ||
      typeof p.photoUrl!=="string" || (p.photoUrl && p.photoUrl!==ids.get(p.id)?.photoUrl &&
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(p.photoUrl)) ||
      !["Batter","Bowler","All-Rounder","Wicketkeeper"].includes(p.primaryRole) ||
      p.soldToFranchiseId || p.status!=="upcoming" || ![6e6,11e6,22e6,42e6].includes(p.basePrice))
      return "Check player details or photo format.";
    seen.add(p.id);
  }
  const all=platformCatalogue(v);
  if(new Set(all.map(p=>(p.name.trim()+"|"+p.nationality.trim()).toLowerCase())).size!==all.length)
    return "A player with this name and country already exists.";
  return "";
}

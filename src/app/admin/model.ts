import { applyLocalCaps } from "@/data/localCaps";
import { isIPL, iplTeams, iplPlayers, iplTiers, iplHistory } from "@/data/ipl";
import { createContext, useContext, type CSSProperties } from "react";
import type { AuctionSetup } from "@/context/AuctionContext";
import type { AuctionSettings, Franchise, Player } from "@/types/auction";
import { INITIAL_FRANCHISES, palette } from "@/data/initialFranchises";

export { palette };
export const teams = Object.keys(palette).map(id => INITIAL_FRANCHISES.find(f => f.id === id)!);
export const leagueTeams = (s:AuctionSettings)=>isIPL(s)?iplTeams:teams;
export const teamName = (team: Franchise) => team.id === "hhk" ? "Hyderabad Kingsmen" : team.name;
export const code = (team: Franchise) => team.id === "hhk" ? "HK" : team.id === "raw" ? "RP" : team.shortName;
export const tint = (color: string, second = color) => ({ "--tone": color, "--second": second } as CSSProperties);
export const colors = (team: Franchise) => tint(...(palette[team.id] || [team.primaryColor, team.secondaryColor]));
export const prices = [
  {price: 6000000, increment: 250000}, {price: 11000000, increment: 500000},
  {price: 22000000, increment: 1000000}, {price: 42000000, increment: 1500000},
];
export const money = (amount: number) => amount >= 1e7 ? "PKR " + amount/1e7 + " Cr" : "PKR " + amount/1e5 + " L";
export const leagueMoney = (s:AuctionSettings) => isIPL(s) ? (n:number)=>money(n).replace("PKR","INR") : money;
export const stamp = (iso?: string | number) => iso ? new Date(iso).toLocaleString("en-GB", {
  timeZone:"Asia/Karachi",weekday:"short", day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"
}) : "Start time not set";
export const signed = (p: Player) => p.status === "retained" || p.status === "direct_signing";
export const cost = (p: Player) => p.additionalSigning ? 0 : (p.soldPrice ?? p.currentPrice);
export const acquired = (p: Player) => p.tradedIn ? "Traded in" : p.additionalSigning ? "Additional DS" : p.status === "direct_signing" ? "DS" : p.status === "retained" ? "Retained" : "Bought";
export function hasCompleteSquad({settings, players, franchises}: Pick<AuctionSetup,"settings"|"players"|"franchises">) {
  return franchises.some(t => roster(players,t).length >= settings.minSquadSize);
}
export const roster = (players: Player[], team: Franchise) => players.filter(p => p.soldToFranchiseId === team.id);
export const roles = { Batter:"🏏", Bowler:"🔴", "All-Rounder":"🏏", Wicketkeeper:"🧤" };
export const roleList = Object.keys(roles) as Player["primaryRole"][];
export const identity = (p: Pick<Player,"name"|"nationality">) => (p.name.trim()+"|"+p.nationality.trim()).toLowerCase();
export const limits = (s: AuctionSettings) => ({
  total:s.maxSignings ?? s.maxRetentions+s.maxDirectForeignSignings,
  retained:s.allowRetentions === false ? 0 : s.maxRetentions, direct:s.maxDirectForeignSignings,
  extra:s.maxAdditionalSignings ?? 0, bonus:s.directSigningBonus ?? Math.max(0,s.maxQualifyingPurse-s.totalPursePerTeam),
  min:s.minOverseasSquad ?? 5, max:s.maxOverseasSquad ?? 7, tiers:s.basePrices || prices,
});

export function newDraft(source: AuctionSettings, name: string, scheduledStartTime: string, ipl=false): AuctionSetup {
  const id = crypto.randomUUID();
  if (ipl) return {
    settings:{...source,id,name,createdAt:Date.now(),deleted:false,roomCode:"IPL-"+id.slice(0,8).toUpperCase(),
      season:"TATA IPL 2027",currency:"INR",openedAt:undefined,rulePreset:"IPL2027",scheduledStartTime,openingQueue:[],customQueue:[],lastSeason:iplHistory,
      totalPursePerTeam:125e7,maxQualifyingPurse:125e7,directSigningBonus:0,basePrices:iplTiers,
      minSquadSize:18,maxSquadSize:25,minOverseasSquad:0,maxOverseasSquad:8,minUncappedU23Squad:0,
      allowRetentions:true,maxRetentions:6,maxSignings:6,maxDirectForeignSignings:0,maxAdditionalSignings:0,
      signingsLocked:false,allowTradesBeforeAuction:true,botBiddingEnabled:false,enableRTM:false},
    franchises:iplTeams.map(f=>({...f})),players:iplPlayers.map(p=>({...p})),tradeOffers:[],
  };
  return {
    settings: { ...source, lastSeason:undefined, deleted:false, openingQueue:[], customQueue:[], id, name, createdAt:Date.now(), roomCode:"PSL-"+id.slice(0,8).toUpperCase(),
      season:"HBL PSL 2027",currency:"PKR",openedAt:undefined, rulePreset:"PSL12", enableRTM:true, scheduledStartTime, totalPursePerTeam:45e7, maxQualifyingPurse:50.5e7,
      basePrices:prices, directSigningBonus:5.5e7, minSquadSize:16, maxSquadSize:20, minOverseasSquad:5,
      maxOverseasSquad:7, minUncappedU23Squad:2, maxRetentions:7, allowRetentions:true, maxDirectForeignSignings:3,
      maxAdditionalSignings:2, maxSignings:7, allowTradesBeforeAuction:true, signingsLocked:false, botBiddingEnabled:false },
    players:[], tradeOffers:[], franchises:teams.map(t=>({...t,ownerName:"",isClaimed:false})),
  };
}

// Preserve cash transfers and auction purchases when changing pre-auction rules.
export function rebalance(room: AuctionSetup, next: AuctionSetup) {
  const paid = (r: AuctionSetup,t: Franchise) => roster(r.players,t).some(p=>p.status==="direct_signing" && !p.additionalSigning);
  const franchises = next.franchises.map(t=>{
    const old = room.franchises.find(f=>f.id===t.id);
    const squad = roster(next.players,t);
    const before = roster(room.players,t);
    const signedCost = (pool: Player[]) => pool.filter(signed).reduce((sum,p)=>sum+cost(p),0);
    const bonus = paid(next,t) ? limits(next.settings).bonus : 0;
    const prevBonus = paid(room,t) ? limits(room.settings).bonus : 0;
    const initialPurse = next.settings.totalPursePerTeam + bonus;
    const cash = next.tradeOffers.reduce((amount, offer) => {
      if (offer.status !== "approved_by_admin" || room.tradeOffers.some(prev=>prev.id===offer.id)) return amount;
      const paid = (offer.offeredCash || 0) - (offer.requestedCash || 0);
      return amount + (offer.fromFranchiseId===t.id ? -paid : offer.toFranchiseId===t.id ? paid : 0);
    },0);
    const remainingPurse = old ? old.remainingPurse + cash + next.settings.totalPursePerTeam - room.settings.totalPursePerTeam
      + bonus - prevBonus + signedCost(before) - signedCost(squad) : initialPurse - signedCost(squad);
    const { minSquadSize,maxSquadSize } = next.settings;
    const {min,max} = limits(next.settings);
    const ids = new Set(squad.map(p=>p.id));
    const cards=next.settings.rtmCardsPerFranchise ?? 2;
    return {...t, ...(!old ? {initialRtmCards:cards,rtmCardsLeft:cards} : {}), initialPurse, remainingPurse, minSquadSize, maxSquadSize, minOverseas:min, maxOverseas:max,
      squadCount:squad.length, playingXI:t.playingXI?.filter(id=>ids.has(id)),
      captainId:ids.has(t.captainId || "") ? t.captainId : undefined,
      viceCaptainId:ids.has(t.viceCaptainId || "") ? t.viceCaptainId : undefined };
  });
  return {...next,franchises};
}

export function invalidSetup(room: AuctionSetup) {
  const { settings:s, franchises,players } = room;
  const l = limits(s);
  if (franchises.length < 2) return "Choose at least two teams.";
  if (s.minSquadSize > s.maxSquadSize || l.min > l.max || l.max > s.maxSquadSize || s.minUncappedU23Squad > s.maxSquadSize)
    return "Check the minimum and maximum squad limits.";
  if (l.extra > l.direct || Math.max(l.retained,l.direct)>l.total || l.total>s.maxSquadSize)
    return "Signing limits must fit within the total and squad size.";
  for(const f of franchises) {
    const squad = roster(players,f);
    const picks = squad.filter(signed);
    const direct = picks.filter(p=>p.status==="direct_signing");
    const extra = direct.filter(p=>p.additionalSigning).length;
    if(f.remainingPurse < Math.max(0,s.minSquadSize-squad.length)*l.tiers[0].price)
      return teamName(f)+" needs more budget to fill the remaining places.";
    if (picks.length > l.total || picks.length-direct.length > l.retained || direct.length-extra > l.direct-l.extra || extra > l.extra)
      return teamName(f)+" exceeds its signing limits.";
    if(squad.length>s.maxSquadSize || squad.filter(p=>p.isOverseas).length>l.max)
      return teamName(f)+" exceeds its squad limits.";
  }
  return "";
}

export const tabs = ["Teams","Players","Pre-auction signings","Trades","Rules","Squads","Playing XIs"] as const;
export type Tab = typeof tabs[number];
export type Modal = "history"|"historyRemove"|"historyLink"|"historyUpload"|"clearPool"|"create"|"edit"|"delete"|"teams"|"budget"|"tier"|"squad"|"limits"|"lock"|"viewer"|"owner"|"remove"|"import"|"catalogue"|"player"|"sign"|"trade"|"photos"|"activate";
export type Popup = {kind:Modal; trade?:import("@/types/auction").TradeOffer; team?:Franchise; player?:Player; price?:number};
export type Desk = {
  reload?:()=>Promise<void>;
  catalogue?:Player[];
  canFillPhoto?:(p:Player)=>boolean;
  defaults?:import("@/lib/platform").Defaults;
  room:AuctionSetup;
  active:boolean;
  locked:boolean;
  show:(kind:Modal, options?:Omit<Popup,"kind">)=>void;
  close:()=>void;
  changeTab:(tab:Tab)=>void;
  save:(changes:Partial<AuctionSetup>,keepOpen?:boolean)=>void;
  notice:(text:string)=>void;
  feedback:string;
  invites:Record<string,string>;
  setInvite:(team:string,url:string)=>void;
  activate:(action:"room"|"owner"|"viewer",team?:Franchise)=>void;
};
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => useContext(DeskContext)!;

// Drafts and the shared live room have distinct lifetimes. Keep drafts private to this
// browser and account, including uploaded photos which can exceed localStorage quotas.
export async function drafts(user:string, write?:AuctionSetup, remove?:string):Promise<AuctionSetup[]> {
  const db = await new Promise<IDBDatabase>((resolve,reject)=>{
    const request = indexedDB.open("hammerdown-drafts",1);
    request.onupgradeneeded = ()=>request.result.createObjectStore("rooms");
    request.onsuccess = ()=>resolve(request.result);
    request.onerror = ()=>reject(request.error);
  });
  return new Promise((resolve,reject)=>{
    const tx = db.transaction("rooms",write||remove?"readwrite":"readonly");
    const store = tx.objectStore("rooms");
    if(write) store.put(write,[user,write.settings.id]);
    if(remove) store.delete([user,remove]);
    const result = store.getAll(IDBKeyRange.bound([user,""],[user,"\uffff"]));
    tx.oncomplete = ()=>{db.close();resolve(result.result.map((room:AuctionSetup)=>({...room,players:room.players.map(applyLocalCaps)})))};
    tx.onabort = ()=>{db.close();reject(tx.error)};
  });
}

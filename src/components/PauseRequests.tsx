import { useEffect, useMemo, useState } from "react";
import { Pause, Clock3, BellRing } from "lucide-react";
import { useAuction } from "@/context/AuctionContext";
import { leagueMoney } from "@/app/admin/model";
import { getNextMinimumIncrement } from "@/lib/rules";
import type { AuctionMessage } from "@/types/auction";

// The protected inbox RPC supplies the role and team. Never trust a team name in message text.
export const pauseText=(auction:string)=>"Pause requested · "+auction;
export const declineText=(auction:string,id:string)=>"Pause declined · "+auction+" · "+id;
const lifetime=120000;
export function OwnerAlert({inRoom=false}:{inRoom?:boolean}){
  const {role,activeFranchise:team,auctionStatus,currentPlayer:player,currentBids=[],watchlists=[],settings,isTimerRunning}=useAuction();
  if(!team || role!=="team_owner" || auctionStatus!=="Live" || !isTimerRunning || player?.status!=="upcoming")return null;
  const target=watchlists.find(w=>w.playerId===player.id && w.franchiseId===team.id);
  const leader=currentBids[currentBids.length-1];
  if(leader?.franchiseId===team.id)return null;
  const outbid=leader && currentBids.some(b=>b.franchiseId===team.id);
  if(!target && !outbid)return null;
  const money=leagueMoney(settings);
  const next=leader?leader.amount+getNextMinimumIncrement(leader.amount,settings.basePrices):player.basePrice;
  return <div className="hd-lot-notice" role="status">
    <BellRing size={17}/>{outbid?"Outbid on "+player.name+" · "+leader.franchiseName+" leads at "+money(leader.amount)
      :"★ Wishlist · "+player.name+" is open for bids"}
    {target?.maxIntendedBid ? <span>{next>target.maxIntendedBid?"Next bid exceeds your target of ":"Target "}{money(target.maxIntendedBid)}</span>:null}
    {!inRoom && <a href="#room">Go to bidding →</a>}
  </div>;
}
export function pauseInbox(messages:AuctionMessage[],auction:string,after:number,now:number){
  const requests=new Map<string,AuctionMessage>();
  const declined=new Set<string>();
  const prefix=declineText(auction,"");
  for(const m of messages){
    if(m.channel!=="owners" || m.timestamp<=after || m.timestamp+lifetime<=now)continue;
    if(m.senderRole==="admin" && m.text.startsWith(prefix))declined.add(m.text.slice(prefix.length));
    if(m.senderRole!=="team_owner" || !m.franchiseId || m.text!==pauseText(auction))continue;
    const previous=requests.get(m.franchiseId);
    if(!previous || m.timestamp>=previous.timestamp)requests.set(m.franchiseId,m);
  }
  return {requests,declined};
}

export function PauseRequests(){
  const {role,activeFranchise,auctionStatus,settings,franchises,messages=[],eventLogs=[],sendMessage,pauseAuction,rtmState}=useAuction();
  const [busy,setBusy]=useState(false);
  const [issue,report]=useState("");
  const [now,tick]=useState(Date.now);
  const live=auctionStatus==="Live";
  const {requests,declined}=useMemo(()=>{
    const since=eventLogs.reduce((n,e)=>["pause","resume","start"].includes(e.type)?Math.max(n,e.timestamp):n,0);
    return pauseInbox(messages,settings.id,since,Math.max(now,Date.now()));
  },[messages,eventLogs,settings.id,now]);
  useEffect(()=>{
    if(!live || !requests.size)return;
    const first=Math.min(...Array.from(requests.values(),m=>m.timestamp));
    const timeout=setTimeout(()=>tick(Date.now()),Math.max(1,first+lifetime-Date.now()+1));
    return ()=>clearTimeout(timeout);
  },[requests,live]);
  useEffect(()=>report(""),[settings.id,live]);
  if(!live || role==="spectator")return null;
  async function post(text:string){
    if(busy)return;
    setBusy(true);report("");
    try {
      if(!await sendMessage("owners",text))throw Error();
    }catch{report("Message not sent. Check your connection and retry.")}
    finally{setBusy(false)}
  }
  if(role==="team_owner" && activeFranchise){
    const request=requests.get(activeFranchise.id);
    const refused=request && declined.has(request.id);
    const waiting=request && !refused;
    return <div className="hd-pause-owner ad-wrap">
      <button className="ad-btn" disabled={busy||!!waiting} onClick={()=>post(pauseText(settings.id))}>
        {waiting?<Clock3/>:<Pause/>}{busy?"Sending…":waiting?"Pause requested":"Request pause"}
      </button>
      <span role="status">{issue || (waiting?"Waiting for the auctioneer. Bidding continues.":refused?"The auctioneer declined your request.":"")}</span>
    </div>;
  }
  if(role!=="admin")return null;
  const pending=franchises.filter(f=>{const r=requests.get(f.id);return r&&!declined.has(r.id)});
  if(!pending.length)return null;
  return <aside className="hd-pause-inbox" aria-label="Pause requests" aria-live="polite">
    {pending.map(team=><div className="ad-wrap" key={team.id}>
      <BellRing/><div className="ad-grow"><strong>{team.name} requested a pause</strong>
      <small>{settings.name}{rtmState?.active?" · Finish RTM before pausing":""}</small></div>
      <button className="ad-btn" disabled={busy} onClick={()=>post(declineText(settings.id,requests.get(team.id)!.id))}>Decline</button>
      <button className="ad-btn ad-go" disabled={busy||rtmState?.active} onClick={pauseAuction}><Pause/>Pause auction</button>
    </div>)}
    {issue && <span role="alert">{issue}</span>}
  </aside>;
}

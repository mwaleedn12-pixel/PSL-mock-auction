import { useState } from "react";
import { ArrowRightLeft, Download, LockKeyhole, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { Franchise, Player, TradeOffer } from "@/types/auction";
import { useAuction } from "@/context/AuctionContext";
import { fetchRemoteAuctionState } from "@/lib/supabase";
import { acquired, code, colors, cost, limits, money, roles, roster, signed, teamName, useDesk, type Popup, type Tab } from "./model";
import { Actions, Amount, Badge, Crest, ModalBox, PanelTitle, Photo } from "./ui";

function DownloadMenu({team,pool,section}:{team:Franchise;pool:Player[];section:string}){
  const {room,notice}=useDesk();
  const [busy,setBusy]=useState(false);
  const download=async(format:string)=>{
    setBusy(true);
    try{
      const {downloadTeam}=await import("./downloads");
      await downloadTeam(format,section,room.settings,team,pool);
    }catch{notice("Could not export this sheet. Please try again.")}
    finally{setBusy(false)}
  };
  return <details className="ad-download">
    <summary className="ad-btn"><Download/>{busy?"Preparing…":section==="Squad"?"Download squad":"Download"}</summary>
    <div className="ad-menu">{["Picture","Excel","CSV"].map(f=><button key={f} disabled={busy} onClick={e=>{e.currentTarget.closest("details")!.open=false;download(f)}}>{f}</button>)}</div>
  </details>;
}

function Signings(){
  const {room:{settings:s,franchises,players},locked,show,changeTab}=useDesk();
  const l=limits(s);
  const picks=players.filter(signed);
  const retained=picks.filter(p=>p.status==="retained").length;
  return <>
    <PanelTitle title="Pre-auction signings" count={picks.length}>
      <button className="ad-btn" disabled={locked||picks.length<2} onClick={()=>show("trade")}><ArrowRightLeft/>Record a trade</button>
      <button className="ad-btn" disabled={locked} onClick={()=>show("lock")}><LockKeyhole/>{s.signingsLocked?"Unlock signings":"Lock signings"}</button>
    </PanelTitle>
    <div className="ad-wrap"><Badge>🔒 {retained} retained · up to {l.retained} per team</Badge><Badge>✍ {picks.length-retained} direct signings · up to {l.direct} per team</Badge>
      <Badge>{l.total} per team before the auction · retained and direct together</Badge></div>
    {!players.length && <div className="ad-empty ad-line">Add players first. Signings are chosen from them.<button className="ad-btn" onClick={()=>changeTab("Players")}>Open Players →</button></div>}
    {franchises.map(t=>{
      const pool=roster(picks,t);
      const n=pool.filter(p=>p.status==="retained").length;
      return <section className="ad-sign ad-themed" style={colors(t)} key={t.id}>
        <div className="ad-wrap"><Crest team={t}/><strong>{teamName(t)}</strong><Badge>{code(t)}</Badge>
          <DownloadMenu team={t} pool={pool} section="Pre-auction signings"/>
          <span className="ad-grow"/><Badge>🔒 {n}/{l.retained}</Badge><Badge>✍ {pool.length-n}/{l.direct}</Badge><Badge>{pool.length}/{l.total}</Badge>
          <div className="ad-balance"><div className="ad-line"><small>BUDGET LEFT</small><b>{money(t.remainingPurse)}</b></div>
            <progress value={t.remainingPurse} max={t.initialPurse}/><small>{Math.max(0,s.minSquadSize-t.squadCount)} places to fill</small>
          </div>
        </div>
        <div className="ad-wrap">
          {pool.map(p=><button key={p.id} className="ad-pick ad-line" disabled={locked} onClick={()=>show("sign",{team:t,player:p})}>
            <Photo p={p}/><span>{p.name}<small>{acquired(p)} · {money(cost(p))}</small></span></button>)}
          <button className="ad-pick" onClick={()=>show("sign",{team:t})} disabled={locked||pool.length>=l.total||!players.some(p=>p.status==="upcoming")}><Plus/>Add signing</button>
        </div>
      </section>;
    })}
  </>;
}

function Squads(){
  const {room:{settings:s,franchises,players}}=useDesk();
  const [id,select]=useState(franchises[0].id);
  const t=franchises.find(f=>f.id===id)||franchises[0];
  const pool=roster(players,t);
  const fill=Math.max(0,s.minSquadSize-pool.length);
  const l=limits(s);
  const spend=(list:Player[])=>money(list.reduce((sum,p)=>sum+cost(p),0));
  const stats=[
    [money(t.remainingPurse),"Purse left"],[spend(pool.filter(p=>!signed(p))),"Spent at auction"],
    [spend(pool.filter(signed)),"Signed before"],[pool.length+"/"+s.maxSquadSize,"Squad"],
    [fill,"Still to fill"],[pool.filter(p=>p.isOverseas).length+"/"+l.max,"Overseas"],
    [money(pool.length===s.maxSquadSize?0:Math.max(0,t.remainingPurse-Math.max(0,fill-1)*l.tiers[0].price)),"Most it can bid"],
  ];
  return <>
    <PanelTitle title="Squads" count={franchises.length}/>
    <div className="ad-picker">{franchises.map(f=><button key={f.id} aria-pressed={f.id===t.id} style={colors(f)} onClick={()=>select(f.id)}>
      <img alt={teamName(f)} src={f.logo}/>{code(f)}<b>{roster(players,f).length}</b></button>)}</div>
    <div key={t.id} className="ad-panel" style={colors(t)}>
      <div className="ad-line ad-themed ad-squad"><Crest team={t}/><div className="ad-grow"><h3>{teamName(t)}</h3><small>{t.isClaimed?t.ownerName:"No owner yet"}</small></div>
        <DownloadMenu team={t} pool={pool} section="Squad"/></div>
      <div className="ad-stats">{stats.map(([n,label])=><div key={label} className="ad-themed"><b>{n}</b><small>{label}</small></div>)}</div>
      {!pool.length?<div className="ad-empty"><span>🏏</span>No players yet.</div>:
        pool.map(p=><div className="ad-row ad-line" key={p.id}><Photo p={p}/><div className="ad-grow">{p.name}<small>{roles[p.primaryRole]} {p.primaryRole} · {p.nationality}</small></div><Badge>{acquired(p)}</Badge>{money(cost(p))}</div>)}
    </div>
  </>;
}
function Elevens(){
  const {room:{franchises,players,settings},active,notice}=useDesk();
  const [snapshot,setSnapshot]=useState<{source:Franchise[];teams:Franchise[]}|null>(null);
  const displayed=snapshot?.source===franchises?snapshot.teams:franchises;
  const [busy,setBusy]=useState(false);
  const refresh=async()=>{
    if(!active){notice("Owners pick their XI in the shared room.");return}
    setBusy(true);
    const latest=await fetchRemoteAuctionState();
    setBusy(false);
    if(!latest || (latest.settings as {id:string})?.id!==settings.id || !Array.isArray(latest.franchises))return notice("Could not refresh the current room.");
    setSnapshot({source:franchises,teams:latest.franchises as Franchise[]});
    notice("Playing XIs refreshed.");
  };
  return <>
    <PanelTitle title="Playing XIs" count={displayed.filter(t=>t.playingXI?.length===11).length}><button className="ad-btn" onClick={refresh} disabled={busy}><RefreshCw/>Refresh</button></PanelTitle>
    <div className="ad-xis">{displayed.map(t=>{
      const pool=(t.playingXI||[]).map(id=>players.find(p=>p.id===id && p.soldToFranchiseId===t.id)).filter((p):p is Player=>!!p);
      return <section className="ad-themed ad-xi" style={colors(t)} key={t.id}>
        <div className="ad-line"><Crest team={t}/><div className="ad-grow"><h3>{teamName(t)}</h3><small>{pool.length?pool.length+" / 11":"NO XI YET"}</small></div>
          {!!pool.length && <DownloadMenu team={t} pool={pool} section="Playing XI"/>}
        </div>
        {!pool.length?<p><span>🏏</span>The owner hasn’t picked an XI.</p>:pool.map((p,i)=><div className="ad-line ad-row" key={p.id}>
          {i+1}<Photo p={p}/>{p.name}{p.id===t.captainId?" (C)":p.id===t.viceCaptainId?" (VC)":""}</div>)}
      </section>;
    })}</div>
  </>;
}
export function Rosters({tab}:{tab:Tab}){
  return tab==="Squads"?<Squads/>:tab==="Playing XIs"?<Elevens/>:<Signings/>;
}
function useTrade(){
  const {room,save,notice}=useDesk();
  const {players,tradeOffers,franchises}=room;
  return (trade:TradeOffer,approve=true)=>{
    const a=players.find(p=>p.id===trade.offeredPlayerId && p.soldToFranchiseId===trade.fromFranchiseId);
    const b=players.find(p=>p.id===trade.requestedPlayerId && p.soldToFranchiseId===trade.toFranchiseId);
    if(approve && (!a||!b || a===b || a.soldToFranchiseId===b.soldToFranchiseId))return notice("Select a player from each of two different teams.");
    const cash=(trade.offeredCash||0)-(trade.requestedCash||0);
    const swapped=players.map(p=>p===a?{...p,tradedIn:true,soldToFranchiseId:trade.toFranchiseId}:p===b?{...p,tradedIn:true,soldToFranchiseId:trade.fromFranchiseId}:p);
    const adjusted=franchises.map(f=>{
      const amount=f.id===trade.fromFranchiseId?-cash:f.id===trade.toFranchiseId?cash:0;
      const squad=roster(swapped,f).map(p=>p.id);
      return {...f,remainingPurse:f.remainingPurse+amount,playingXI:f.playingXI?.filter(id=>squad.includes(id)),
        captainId:squad.includes(f.captainId||"")?f.captainId:undefined,viceCaptainId:squad.includes(f.viceCaptainId||"")?f.viceCaptainId:undefined};
    });
    if(approve && adjusted.some(f=>f.remainingPurse<0))return notice("The cash payment exceeds the remaining purse.");
    const record:TradeOffer={...trade,status:approve?"approved_by_admin":"rejected"};
    save({tradeOffers:[record,...tradeOffers.filter(t=>t.id!==trade.id)],...(approve?{players:swapped,franchises:adjusted}:{})});
  };
}
export function Trades(){
  const {room:{players,tradeOffers,settings},show,locked}=useDesk();
  const {auctionStatus}=useAuction();
  const decide=useTrade();
  const allowed=locked?auctionStatus==="Completed"&&settings.allowTradesAfterAuction!==false:settings.allowTradesBeforeAuction!==false;
  return <>
    <PanelTitle title="Trades" count={tradeOffers.length}>
      <button className="ad-btn" disabled={!allowed||new Set(players.map(p=>p.soldToFranchiseId).filter(Boolean)).size<2} onClick={()=>show("trade")}><ArrowRightLeft/>Record a trade</button>
    </PanelTitle>
    {!tradeOffers.length && <div className="ad-empty"><span>🔄</span>No trades yet.<small>When two teams agree a deal, use Record a trade.</small></div>}
    {tradeOffers.map(t=><div className="ad-line ad-row" key={t.id}>
      <div className="ad-grow"><strong>{players.find(p=>p.id===t.offeredPlayerId)?.name} ↔ {players.find(p=>p.id===t.requestedPlayerId)?.name}</strong>
        <small>{t.fromFranchiseId.toUpperCase()} · {t.toFranchiseId.toUpperCase()} · {t.status.replaceAll("_"," ")} {t.offeredCash?money(t.offeredCash):""}</small>
      </div>
      {t.status==="pending" && <><button className="ad-btn" onClick={()=>decide(t,false)}>Reject</button><button className="ad-btn ad-go" disabled={!allowed} onClick={()=>decide(t)}>Approve</button></>}
    </div>)}
  </>;
}
function TradeForm(){
  const {room:{franchises,players}}=useDesk();
  const decide=useTrade();
  const [ids,select]=useState(["",""]);
  const [cash,amount]=useState(0);
  const selected=ids.map(id=>players.find(p=>p.id===id));
  return <ModalBox title="Record a trade">
    {ids.map((value,i)=><label key={i} className="ad-field">{i?"Player requested":"Player offered"}
      <select value={value} onChange={e=>select(i?[ids[0],e.target.value]:[e.target.value,""])}>
        <option value="">Select player</option>
        {franchises.filter(t=>!i||t.id!==selected[0]?.soldToFranchiseId).map(t=><optgroup label={teamName(t)} key={t.id}>
          {roster(players,t).map(p=><option value={p.id} key={p.id}>{p.name} · {code(t)}</option>)}
        </optgroup>)}
      </select></label>)}
    <Amount optional label="Cash offered (optional)" value={cash} set={amount}/>
    <Actions disabled={!selected[0]||!selected[1]||cash<0} label="Record trade" onSave={()=>decide({
      id:crypto.randomUUID(),status:"pending",createdAt:Date.now(),offeredPlayerId:ids[0],requestedPlayerId:ids[1],
      fromFranchiseId:selected[0]!.soldToFranchiseId!,toFranchiseId:selected[1]!.soldToFranchiseId!,offeredCash:cash
    })}/>
  </ModalBox>;
}

function SignForm({team,player}:{team:Franchise;player?:Player}){
  const {room:{players,settings},save}=useDesk();
  const l=limits(settings);
  const [id,select]=useState(player?.id||"");
  const [price,setPrice]=useState(player?.soldPrice||0);
  const [kind,setKind]=useState(player?.additionalSigning?2:player?.status==="direct_signing"?1:0);
  const [query,search]=useState("");
  const [remove,confirm]=useState(false);
  const apply=(undo=false)=>save({players:players.map((p):Player=>p.id!==id?p:undo?
    {...p,status:"upcoming",soldToFranchiseId:undefined,soldPrice:undefined,currentPrice:p.basePrice,isRetained:false,isDirectSigning:false,additionalSigning:false,tradedIn:false}:
    {...p,soldToFranchiseId:team.id,status:kind?"direct_signing":"retained",isRetained:!kind,isDirectSigning:!!kind,additionalSigning:kind===2,soldPrice:kind===2?0:price,currentPrice:kind===2?0:price})});
  return <ModalBox title={player?"Edit signing":"Add signing"}>
    <div className="ad-line ad-inset" style={colors(team)}><Crest team={team}/><h3>{teamName(team)}</h3></div>
    {!player && <input type="search" placeholder="Search players" value={query} onChange={e=>search(e.target.value)}/>}
    <select aria-label="Player" disabled={!!player} value={id} onChange={e=>{select(e.target.value);setPrice(players.find(p=>p.id===e.target.value)?.basePrice||0)}}>
      <option value="">Choose a player</option>
      {players.filter(p=>p.id===id || (p.status==="upcoming"&&p.name.toLowerCase().includes(query.toLowerCase()))).map(p=><option key={p.id} value={p.id}>{p.name} · {p.nationality}</option>)}
    </select>
    <strong>How did the player join?</strong>
    {["Retained","Purse-paid direct signing","Additional direct signing"].map((name,i)=><label key={name} className="ad-inset ad-line">
      <input type="radio" name="sign-type" checked={kind===i} onChange={()=>setKind(i)}/>{name}<Badge>{[l.retained,l.direct-l.extra,l.extra][i]} per team</Badge>
    </label>)}
    {kind<2 && <Amount key={id} label="Signing price" value={price} set={setPrice}/>}
    <Actions label={player?"Save changes":"Add signing"} onSave={()=>apply()} disabled={!id || (kind<2&&price<=0)}>
      {player && <button className="ad-btn ad-danger" onClick={()=>remove?apply(true):confirm(true)}><Trash2/>{remove?"Confirm removal":"Remove"}</button>}
    </Actions>
  </ModalBox>;
}
export function RosterDialog({popup}:{popup:Popup}){
  if(popup.kind==="trade")return <TradeForm/>;
  if(popup.kind==="sign"&&popup.team)return <SignForm team={popup.team} player={popup.player}/>;
  return null;
}

import { currency, leagueLogo, isIPL } from "@/data/ipl";
import { leagueTeams, leagueMoney } from "./model";
import { useState, type ReactNode } from "react";
import { ArrowRightLeft, CalendarDays, Check, ChevronDown, Copy, Eye, FileSignature, Gavel, LayoutGrid, Link2, LockKeyhole, PencilLine, Plus, Settings2, Shield, Sparkles, Trash2, Users } from "lucide-react";
import { useAuction } from "@/context/AuctionContext";
import { getSupabase, scoped } from "@/lib/supabase";
import { viewerLink } from "@/lib/viewer";
import { hasCompleteSquad, colors, limits, money, signed, stamp, tabs, teams, teamName, code, useDesk, type Popup, type Tab } from "./model";
import { Actions, Badge, Crest, ModalBox, PanelTitle, Stack } from "./ui";
import { Rules } from "./Rules";
import { Pool } from "./Players";
import { Rosters, Trades } from "./Rosters";

const icons=[Shield,Users,FileSignature,ArrowRightLeft,Settings2,LayoutGrid,PencilLine];
function Guide(){
  const {room,active,locked,show,changeTab,activate,invites}=useDesk();
  const {settings:s,franchises:f,players:p}=room;
  const [expanded,expand]=useState(true);
  const l=limits(s);
  const money=leagueMoney(s);
  const count=p.filter(signed).length;
  const steps:[string,string,ReactNode,boolean?,boolean?][]=[
    ["Teams taking part",f.length+" teams take part",<button disabled={locked} onClick={()=>show("teams")}><Shield/>Choose teams</button>],
    ["Budget",money(s.totalPursePerTeam)+" for each team · "+money(l.bonus)+" more with a purse-paid direct signing",<button disabled={locked} onClick={()=>show("budget")}><PencilLine/>Change</button>],
    ["Base prices and bid increases",l.tiers.length+" base prices, "+money(l.tiers[0].price)+" to "+money(l.tiers[l.tiers.length-1].price),<button onClick={()=>{changeTab("Rules");requestAnimationFrame(()=>document.getElementById("bid-settings")?.scrollIntoView({block:"center"}))}}><PencilLine/>Change</button>],
    ["Squad rules",s.minSquadSize+"–"+s.maxSquadSize+" players · "+l.min+"–"+l.max+" overseas · at least "+s.minUncappedU23Squad+" uncapped",<button disabled={locked} onClick={()=>show("squad")}><PencilLine/>Change</button>],
    ["Players",p.length?p.length+" players · "+p.filter(v=>v.photoUrl).length+" with photos":"No players yet. A catalogue brings in a whole league at once, with photos.",p.length?
      <><button disabled={locked} onClick={()=>show("photos")}>Upload photos</button><button onClick={()=>changeTab("Players")}><Users/>See the players</button></>:
      <><button className="ad-btn ad-go" disabled={locked} onClick={()=>show("catalogue")}>Add from a player catalogue</button><button className="ad-btn" disabled={locked} onClick={()=>show("import")}>Import Excel or CSV</button></>,!!p.length],
    ["Pre-auction signings",(count?count+" signed":"None signed yet")+" · up to "+l.total+" per team · "+(s.signingsLocked?"locked for owners":"owners can add theirs"),<><button onClick={()=>changeTab("Pre-auction signings")}>View signings</button><button disabled={locked} onClick={()=>show("lock")}><LockKeyhole/>{s.signingsLocked?"Unlock":"Lock for owners"}</button></>],
    ["Trades",[s.allowTradesBeforeAuction!==false?"Before auction":"",s.allowTradesAfterAuction?"After auction":""].filter(Boolean).join(" · ") || "Disabled",<button disabled={locked} onClick={()=>show("edit")}><PencilLine/>Trade windows</button>,false,true],
    ["Viewers","People who watch the auction live without bidding.",<button className="ad-btn" onClick={()=>activate("viewer")}><Eye/>Invite a viewer</button>,false,true],
    ["Start time",stamp(s.scheduledStartTime),<button onClick={()=>show("edit")}><PencilLine/>Change</button>,!!s.scheduledStartTime],
  ];
  const required=steps.filter(r=>!r[4]);
  const done=required.filter(r=>r[3]!==false).length;
  const task=(row:typeof steps[number],i:number)=>{
    const [title,detail,actions,ready=true,optional]=row;
    const next=!optional && !ready && steps.find(v=>v[3]===false)===row;
    return <div className={"ad-task ad-line"+(next?" ad-next":"")} key={title}>
      <span className={ready?"ad-tick":""}>{ready?<Check/>:i+1}</span>
      <div className="ad-grow"><strong>{title}</strong>{next?<Badge>NEXT</Badge>:optional?<Badge>OPTIONAL</Badge>:null}<small>{detail}</small></div>
      <div className="ad-wrap">{actions}</div>
    </div>;
  };
  return <section className="ad-guide">
    <div className="ad-line"><span className="ad-guide-icon"><Sparkles/></span>
      <div className="ad-grow"><strong>Setup guide</strong><small>{done} of {required.length} steps done · {done===required.length?"Ready to start":(required.length-done)+" more before you can start"}</small></div>
      <div className="ad-progress">{required.map((r,i)=><i key={i} className={r[3]===false?"ad-todo":""}/>)}</div>
      <button className="ad-btn" aria-expanded={expanded} aria-controls="ad-steps" onClick={()=>expand(!expanded)}>{expanded?"Hide":"Show"} steps <ChevronDown/></button>
    </div>
    <div id="ad-steps" className="ad-steps" aria-hidden={!expanded}>
      <div className="ad-duo"><div>{steps.slice(0,5).map(task)}</div><div>{steps.slice(5).map((row,i)=>task(row,i+5))}</div></div>
    </div>
  </section>;
}
export function AuctionDesk({tab}:{tab:Tab}){
  const {room,active,show,changeTab,activate}=useDesk();
  const {auctionStatus}=useAuction();
  const xiReady=(active && auctionStatus==="Completed") || hasCompleteSquad(room);
  if(!xiReady && tab==="Playing XIs") tab="Squads";
  const {settings:s,franchises,players,tradeOffers}=room;
  const counts=[franchises.length,players.length,players.filter(signed).length,tradeOffers.length,"4/4",players.filter(p=>p.soldToFranchiseId).length];
  return <>
    <div className="ad-eyebrow">AUCTION</div>
    <section className={"ad-banner ad-line ad-green"+(isIPL(s)?" hd-ipl":"")}>
      <img className="ad-psl" src={leagueLogo(s)} alt={s.season}/>
      <div className="ad-grow"><small>{s.season}</small>
        <h1>{s.name}</h1><button onClick={()=>show("edit")}><CalendarDays/>{stamp(s.scheduledStartTime)}</button>
        <div className="ad-wrap"><Badge>{active?auctionStatus:"Draft"}</Badge>{s.createdAt && <span>Created {stamp(s.createdAt).split(",")[1]}</span>}<Badge>{currency(s)}</Badge></div>
      </div>
      <div className="ad-ops">
        <button className="ad-btn ad-go" onClick={()=>activate("room")}><Gavel/> Open room</button>
        <button className="ad-btn" onClick={()=>show("edit")}><PencilLine/>Edit auction</button>
        <small><LockKeyhole/>Currency locked · amounts are set</small>
      </div>
    </section>
    <Guide/>
    <nav className="ad-tabs" id="ad-tabs" aria-label="Auction setup">
      {tabs.map((t,i)=>{if(t==="Playing XIs"&&!xiReady)return null;const Icon=icons[i];return <button key={t} aria-pressed={tab===t} onClick={()=>changeTab(t)}><Icon/>{t}{counts[i]!==undefined && <b>{counts[i]}</b>}</button>})}
    </nav>
    <div key={tab} className="ad-panel">
      {tab==="Teams"?<Teams/>:tab==="Rules"?<Rules/>:tab==="Players"?<Pool/>:tab==="Trades"?<Trades/>:<Rosters tab={tab}/>}
    </div>
  </>;
}
function Teams(){
  const {room,locked,active,show,activate,invites}=useDesk();
  const teams=leagueTeams(room.settings);
  const selected=room.franchises;
  const claimed=selected.filter(f=>f.isClaimed).length;
  const issued=selected.filter(f=>active && !f.isClaimed && invites[f.id]).length;
  return <>
    <PanelTitle title="Teams" count={selected.length}>
      <progress value={claimed} max={selected.length}/><small>{claimed} of {selected.length} with owners · {issued} invited</small>
      <button disabled={locked} className="ad-btn" onClick={()=>show("teams")}><Shield/>Choose teams</button>
    </PanelTitle>
    <div className="ad-teams">
      {teams.map(item=>{
        const team=selected.find(t=>t.id===item.id);
        if(!team) return null;
        const pending=active && invites[team.id];
        return <article className="ad-team ad-themed" style={colors(team)} key={team.id}>
          <Crest team={team}/><h3>{teamName(team)}</h3>
          <div className="ad-line"><Badge>{code(team)}</Badge><i/><i/></div>
          {team.isClaimed?<div className="ad-claimed">
            <strong>{team.ownerName}</strong>
            <div className="ad-line"><button className="ad-btn" onClick={()=>show("owner",{team})}>Details</button><button className="ad-btn" disabled={locked||!active} onClick={()=>show("remove",{team})}><Trash2/>Remove</button></div>
          </div>:pending?<><div className="ad-wait"><Link2/>Invited · waiting</div>
            <button className="ad-btn" onClick={()=>activate("owner",team)}><Copy/>Manage link</button></>:
          <><span className="ad-no-owner">No owner</span><button className="ad-btn" onClick={()=>activate("owner",team)}><Plus/>Assign owner</button></>}
        </article>;
      })}
    </div>
    <section className="ad-viewers"><PanelTitle title="Viewers"><button className="ad-btn" onClick={()=>activate("viewer")}><Eye/>Add viewer</button></PanelTitle>
      <div className="ad-empty ad-line"><Eye/>Share a read-only link to watch this auction.</div>
    </section>
  </>;
}
export function TeamDialogs({popup}:{popup:Popup}){
  const {room,active,close,save,notice,invites,setInvite}=useDesk();
  const {issueFranchiseInvite,releaseFranchise}=useAuction();
  const [taking,choose]=useState(room.franchises.map(t=>t.id));
  const [busy,setBusy]=useState(false);
  const [copied,setCopied]=useState(false);
  const {kind,team}=popup;
  if(kind==="teams"){
    const teams=leagueTeams(room.settings);
    const included=teams.filter(t=>taking.includes(t.id));
    const absent=teams.filter(t=>!taking.includes(t.id));
    return <ModalBox title="Choose teams">
      <div className="ad-line ad-inset"><strong className="ad-figure">{included.length}</strong> of {teams.length} teams selected <Stack items={included}/></div>
      <div className="ad-choices">{teams.map(t=>{
        const yes=taking.includes(t.id);
        const signings=room.players.filter(p=>p.soldToFranchiseId===t.id).length;
        const bound=room.franchises.find(f=>f.id===t.id)?.isClaimed || room.players.some(p=>p.soldToFranchiseId===t.id) || (active && !!invites[t.id]);
        return <button key={t.id} disabled={bound} style={colors(t)} aria-pressed={yes} onClick={()=>choose(yes?taking.filter(id=>id!==t.id):[...taking,t.id])}>
          <Crest team={t}/><strong>{teamName(t)}</strong><small>{signings?signings+" signed players":bound?"Assigned":yes?"Participating":"Excluded"}</small>{yes&&<Check/>}
        </button>;
      })}</div>
      {!!absent.length && <p className="ad-inset">{absent.map(teamName).join(", ")} {absent.length===1?"sits":"sit"} out</p>}
      <Actions label="Save teams" disabled={included.length<2} onSave={()=>save({franchises:included.map(t=>room.franchises.find(f=>f.id===t.id)||{...t,ownerName:"",isClaimed:false})})}/>
    </ModalBox>;
  }
  if(kind==="remove" && team){
    const remove=async()=>{
      const client=getSupabase();
      if(client){
        setBusy(true);
        const {error}=scoped?await client.rpc("hd_private",{op:"release",r:room.settings.id,payload:{team:team.id}}):await client.rpc("psl_release_franchise",{p_franchise_id:team.id});
        setBusy(false);
        if(error) return notice(error.message);
      }
      setInvite(team.id,"");releaseFranchise(team.id);close();
    };
    return <ModalBox title="Remove owner"><p>Remove {team.ownerName} from {teamName(team)}? Their squad stays with the franchise.</p>
      <Actions label="Remove owner" onSave={remove} disabled={busy}/></ModalBox>;
  }
  if(kind!=="viewer" && kind!=="owner") return null;
  const link=team?invites[team.id]:viewerLink(room.settings,location.origin,scoped);
  const issue=async(cancel=false)=>{
    if(!team)return;
    setBusy(true);notice("");setCopied(false);
    const result=await issueFranchiseInvite(team.id);
    setBusy(false);
    if(!result.success || !result.code) return notice(result.message);
    setInvite(team.id,cancel?"":location.origin+"/join"+(scoped?"?auction="+room.settings.id:"")+"#"+new URLSearchParams({team:team.id,invite:result.code}));
    if(cancel) close();
  };
  return <ModalBox title={team?team.isClaimed?"Owner details":"Assign owner":"Add viewer"}>
    <div className="ad-line ad-themed ad-invite" style={team?colors(team):undefined}>
      {team?<Crest team={team}/>:<Eye/>}<div><h3>{team?teamName(team):room.settings.name}</h3><small>{team?code(team):"VIEW ONLY"}</small></div>
    </div>
    {team?.isClaimed?<p>{team.ownerName}</p>:<>
      <p>{team?"Send this one-time link only to this team’s owner. It expires in 72 hours. Generating a new link replaces the previous one.":"Anyone with this link can watch the shared room without bidding."}</p>
      {!team && room.settings.roomCode && <label className="ad-field">Viewer code<input readOnly onFocus={e=>e.target.select()} value={room.settings.roomCode}/></label>}
      {link && <label className="ad-field">Invitation link<input readOnly onFocus={e=>e.target.select()} value={link}/></label>}
      <div className="ad-actions">
        {team && link && <button className="ad-btn ad-danger" disabled={busy} onClick={()=>issue(true)}>Cancel invite</button>}
        {team && <button className={"ad-btn "+(!link?"ad-go":"")} disabled={busy} onClick={()=>issue()}><Link2/>{busy?"Please wait…":link?"New link":"Generate link"}</button>}
        {link && <button className="ad-btn ad-go" disabled={busy} onClick={async()=>{try{await navigator.clipboard.writeText(link);setCopied(true)}catch{notice("Select the link to copy it manually.")}}}><Copy/>{copied?"Copied":"Copy link"}</button>}
      </div>
    </>}
  </ModalBox>;
}

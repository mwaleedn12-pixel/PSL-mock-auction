"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Asterisk, CalendarDays, ChevronDown, Gavel, LockKeyhole, LogOut, Moon, Plus, Settings2, Shield, Sun, Trash2 } from "lucide-react";
import { Brand, useMotionPreference, usePreference } from "@/components/HammerdownFrame";
import { useAuction, type AuctionSetup } from "@/context/AuctionContext";
import type { AdminUser, Franchise } from "@/types/auction";
import { DeskContext, drafts, invalidSetup, newDraft, rebalance, stamp, tabs, teams, type Popup, type Tab } from "./model";
import { Actions, Badge, ModalBox, PanelTitle, Stack } from "./ui";
import { AuctionDesk, TeamDialogs } from "./Teams";
import { RulesDialog } from "./Rules";
import { PoolDialog } from "./Players";
import { RosterDialog } from "./Rosters";
import "./admin.css";

function Header({user,home,children}:{user?:AdminUser|null;home:()=>void;children:ReactNode}) {
  const [bright,setBright]=usePreference("hammerdown.bright",false);
  const {moving,reduced,toggleMotion}=useMotionPreference();
  const halo=useRef<HTMLDivElement>(null);
  const {logoutToSpectator}=useAuction();
  const router=useRouter();
  return <div className="hd ad" data-theme={bright?"bright":"dark"} data-motion={moving?"on":"off"}
    onPointerMove={event=>{
      if(!halo.current || event.pointerType!=="mouse") return;
      halo.current.style.transform=`translate3d(${event.clientX}px,${event.clientY}px,0)`;
      halo.current.hidden=false;
    }}
    onPointerLeave={()=>{if(halo.current) halo.current.hidden=true}}>
    {moving && <div ref={halo} className="ad-halo" aria-hidden="true" hidden/>}
    <header className="ad-bar ad-line">
      <Brand onBack={home}/>
      <button className="ad-btn ad-square" aria-label="Change theme" onClick={()=>setBright(!bright)}>{bright?<Moon/>:<Sun/>}</button>
      {user && <details className="ad-account">
        <summary><span>{user.name.split(" ").map(n=>n[0]).slice(0,2).join("")}</span><div>{user.name}<small>Auctioneer</small></div><ChevronDown/></summary>
        <div className="ad-menu">
          <button onClick={e=>{e.currentTarget.closest("details")!.open=false;home()}}><Gavel/>Dashboard</button>
          <Link href="/admin/controls"><Settings2/>Advanced controls</Link>
          <Link href="/auction"><Gavel/>Live room</Link>
          <button disabled={reduced} aria-pressed={moving} onClick={toggleMotion}><Asterisk/>{reduced?"Motion off on device":moving?"Motion on":"Motion off"}</button>
          <button onClick={()=>{logoutToSpectator();router.replace("/")}}><LogOut/>Sign out</button>
        </div>
      </details>}
    </header>
    <main className="ad-main">{children}</main>
  </div>;
}

function CreateOptions({select}:{select:()=>void}) {
  return <>
    <h1>Create <em>auction</em></h1>
    <div className="ad-duo ad-create">
      <button className="ad-preset ad-green" onClick={select}>
        <img className="ad-psl" src="/hammerdown/psl.png" alt="HBL PSL"/>
        <strong>HBL PSL 2027</strong>
        <small>HBL PSL 2027 · SEASON 12 · PKR</small>
        <Stack items={teams}/>
        <PresetStats/>
        <span className="ad-line ad-select"><CalendarDays/>Published 27 Nov 2026<span className="ad-btn ad-go">Select <ArrowRight/></span></span>
      </button>
      <div><div className="ad-custom"><LockKeyhole/><Shield/><Plus/><strong>CUSTOM</strong>Not available yet</div>
        <p className="ad-note"><LockKeyhole/>Custom setups are not available yet.</p>
      </div>
    </div>
  </>;
}
function PresetStats(){
  return <span className="ad-wrap ad-preset-stats">{["0 players","4 base prices","0 signings","Budget PKR 45 Cr","Squad 16–20"].map(s=><Badge key={s}>{s}</Badge>)}</span>;
}

function EditAuction({room,save,remove}:{room?:AuctionSetup;save:(name:string,start:string)=>void;remove?:()=>void}){
  const [name,setName]=useState(room?.settings.name || "HBL PSL 2027 Auction");
  const last=room?.settings.scheduledStartTime;
  const local=last && Number.isFinite(Date.parse(last)) ? new Date(Date.parse(last)+5*3600000).toISOString() : "";
  const [date,setDate]=useState(local.slice(0,10));
  const [time,setTime]=useState(local.slice(11,16));
  const start=date && time ? date+"T"+time+":00+05:00" : "";
  return <ModalBox title={room?"Edit auction":"Create auction"}>
    {!room && <>
      <div className="ad-green ad-mini">
        <div className="ad-line"><img src="/hammerdown/psl.png" alt="" className="ad-psl"/><div><h3>HBL PSL 2027</h3><small>HBL PSL 2027 · PKR · 8 teams</small></div></div>
        <Stack items={teams}/>
      </div>
      <PresetStats/>
    </>}
    <label className="ad-field">Auction name<input data-focus maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
    {!room && <small>3–100 characters · unique to your dashboard</small>}
    <strong>Auction start <Badge>Optional</Badge></strong>
    <div className="ad-line ad-date">
      <label className="ad-field">Date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label className="ad-field">Time<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
      {(date||time) && <button className="ad-btn" onClick={()=>{setDate("");setTime("")}}>Clear</button>}
    </div>
    <small>{start?stamp(start):"You can change this later."} <Badge>Asia/Karachi</Badge></small>
    <Actions label={room?"Save changes":"Create auction"} disabled={name.trim().length<3 || !!date!==!!time} onSave={()=>save(name.trim(),start)}>
      {remove && <button className="ad-btn ad-danger" onClick={remove}><Trash2/>Delete auction</button>}
    </Actions>
  </ModalBox>;
}

export default function AdminPage(){
  const {role,adminUser}=useAuction();
  const router=useRouter();
  if(role!=="admin" || !adminUser) return <Header home={()=>router.push("/")}>
    <div className="ad-empty"><Shield/><h2>Auctioneer dashboard</h2>
      <Link className="ad-btn ad-go" href="/#login">Sign in <ArrowRight/></Link></div></Header>;
  return <Workspace key={adminUser.id} user={adminUser}/>;
}

function Workspace({user}:{user:AdminUser}){
  const app=useAuction();
  const router=useRouter();
  const [saved,setSaved]=useState<AuctionSetup[]>([]);
  const [screen,setScreen]=useState("");
  const [popup,setPopup]=useState<Popup|null>(null);
  const [tab,setTab]=useState<Tab>("Teams");
  const [feedback,notice]=useState("");
  const [next,setNext]=useState<"room"|"owner"|"viewer">("room");
  const [invites,setInvites]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState(false);
  const shared:AuctionSetup={settings:app.settings, franchises:app.franchises, players:app.players, tradeOffers:app.tradeOffers};
  const all=[shared,...saved.filter(r=>r.settings.id!==shared.settings.id)];
  const selected=all.find(r=>r.settings.id===screen);
  const room=selected || shared;
  const active=room.settings.id===shared.settings.id;
  const running=["Live","Paused"].includes(app.auctionStatus);
  const locked=active && (running || app.auctionStatus==="Completed");
  const close=()=>{setPopup(null);notice("")};
  const show=(kind:Popup["kind"],opts={})=>{notice("");setPopup({kind,...opts})};
  useEffect(()=>{
    const sync=()=>{setPopup(null);setScreen(location.hash.slice(1));setTab("Teams");notice("")};
    sync();
    window.addEventListener("hashchange",sync);
    drafts(user.id).then(setSaved).catch(()=>notice("Browser storage unavailable. Drafts could not be loaded."));
    return ()=>window.removeEventListener("hashchange",sync);
  },[user.id]);
  const navigate=(id="")=>{
    window.history.pushState(null,"",id?"#"+id:"/admin");
    setScreen(id);setTab("Teams");close();window.scrollTo({top:0,behavior:"instant"});
  };
  const write=async (draft?:AuctionSetup,remove?:string)=>{
    if(busy) return false;
    setBusy(true);
    try { setSaved(await drafts(user.id,draft,remove));return true }
    catch {notice("Could not save this draft. Check browser storage and try again.");return false}
    finally {setBusy(false)}
  };
  const save=async (changes:Partial<AuctionSetup>,keepOpen=false)=>{
    if(busy) return;
    const updated={...room,...changes};
    const result=locked ? updated : rebalance(room,updated);
    const error=!locked && invalidSetup(result);
    if(error){notice(error);return}
    if(active) app.saveSetup(result);
    else if(!await write(result)) return;
    if(!keepOpen) close();
    else notice("");
  };
  const edit=async (name:string,scheduledStartTime:string)=>{
    if(all.some(r=>r.settings.id!==selected?.settings.id && r.settings.name.toLowerCase()===name.toLowerCase())) return notice("Choose a different auction name.");
    if(selected) return save({settings:{...room.settings,name,scheduledStartTime}});
    const draft=newDraft(shared.settings,name,scheduledStartTime);
    if(await write(draft)) navigate(draft.settings.id);
  };
  const proceed=(action:typeof next,team?:Franchise)=>{
    if(action==="room") router.push("/auction");
    else show(action,{team});
  };
  const activate=(action:typeof next,team?:Franchise)=>{
    if(action==="room" && !room.players.length){
      changeTab("Players");
      notice("Add players to open the auction room.");
      return;
    }
    if(active) return proceed(action,team);
    setNext(action);show("activate",{team});
  };
  const publish=async ()=>{
    if(running || busy) return;
    if(!await write(shared)) return;
    // Owner accounts are tied to franchises across the single shared room.
    const franchises=room.franchises.map(t=>{
      const existing=shared.franchises.find(f=>f.id===t.id);
      return {...t,isClaimed:!!existing?.isClaimed,ownerName:existing?.isClaimed?existing.ownerName:""};
    });
    app.saveSetup({...room,franchises});
    const target=franchises.find(t=>t.id===popup?.team?.id);
    close();proceed(next,target);
  };
  const changeTab=(t:Tab)=>{
    setTab(t);
    requestAnimationFrame(()=>document.getElementById("ad-tabs")?.scrollIntoView({block:"start"}));
  };
  const setInvite=(team:string,url:string)=>setInvites(old=>({...old,[team]:url}));
  return <Header user={user} home={()=>navigate()}>
    <DeskContext.Provider value={{room,active,locked,show,close,save,changeTab,notice,feedback,invites,setInvite,activate}}>
    {screen==="create" || selected ? <button className="ad-back" onClick={()=>navigate()}><ArrowLeft/> Dashboard</button> : null}
    {screen==="create" ? <CreateOptions select={()=>show("create")}/> : selected ? <AuctionDesk key={screen} tab={tab}/> :
      <>
        <h1>Welcome, <span>{user.name}</span></h1>
        <p className="ad-sub">{user.email}</p>
        <nav className="ad-switch">
          <button aria-pressed={screen!=="teams"} onClick={()=>navigate()}><Gavel/>My auctions</button>
          <button aria-pressed={screen==="teams"} onClick={()=>navigate("teams")}><Shield/>My teams</button>
        </nav>
        {screen==="teams" ? <>
          <PanelTitle title="My teams"/>
          {all.flatMap(r=>r.franchises.filter(t=>t.claimedByUserId===user.id)).length ?
            all.map(r=>r.franchises.filter(t=>t.claimedByUserId===user.id).map(t=><button className="ad-auction ad-green" key={r.settings.id+t.id} onClick={()=>navigate(r.settings.id)}>{t.name} · {r.settings.name}</button>)) :
            <div className="ad-empty ad-line"><Shield/>No teams yet. When a league invites you to own a team, it appears here.</div>}
        </> : <>
          <PanelTitle title="Auctions" count={all.length}><button className="ad-btn ad-go" onClick={()=>navigate("create")}><Plus/>Create auction</button></PanelTitle>
          {all.map(r=><button className="ad-auction ad-green ad-line" key={r.settings.id} onClick={()=>navigate(r.settings.id)}>
            <img className="ad-psl" src="/hammerdown/psl.png" alt="HBL PSL"/>
            <span className="ad-grow"><strong>{r.settings.name}</strong>
              <span className="ad-wrap"><Badge>{r===shared?app.auctionStatus:"Draft"}</Badge><CalendarDays/>{stamp(r.settings.scheduledStartTime)}<Badge>PKR</Badge></span>
            </span><Stack items={r.franchises}/>{r.franchises.length} teams <ArrowRight/>
          </button>)}
        </>}
      </>}
    {popup && <>
      {(popup.kind==="create"||popup.kind==="edit") && <EditAuction room={selected} save={edit} remove={selected&&!active?()=>show("delete"):undefined}/>}
      {popup.kind==="delete" && !active && <ModalBox title="Delete auction"><p>Delete the draft “{room.settings.name}” and its setup from this browser?</p>
        <Actions label="Delete auction" disabled={busy} onSave={async()=>{if(await write(undefined,room.settings.id))navigate()}}/></ModalBox>}
      {popup.kind==="activate" && <ModalBox title="Use the shared room">
        <p>{running?"Finish the live auction before switching rooms.":"This makes "+room.settings.name+" the shared auction. The current setup will be saved as a draft in this browser. Franchise accounts stay with their teams."}</p>
        <Actions label="Use this auction" disabled={busy||running} onSave={publish}/>
      </ModalBox>}
      <TeamDialogs key={"team"+popup.kind} popup={popup}/>
      <RulesDialog key={"rules"+popup.kind} popup={popup}/>
      <PoolDialog key={"pool"+popup.kind} popup={popup}/>
      <RosterDialog key={"squad"+popup.kind} popup={popup}/>
    </>}
    {!popup && feedback && <button className="ad-toast" role="alert" onClick={()=>notice("")}>{feedback} ×</button>}
    </DeskContext.Provider>
  </Header>;
}

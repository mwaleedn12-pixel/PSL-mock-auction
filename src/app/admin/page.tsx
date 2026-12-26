"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

import { useRouter } from "next/navigation";
import { Crown, ArrowLeft, ArrowRight, CalendarDays, Gavel, LockKeyhole, Plus, Shield, Trash2 } from "lucide-react";
import { useMotionPreference, usePreference } from "@/components/HammerdownFrame";
import { useAuction, type AuctionSetup } from "@/context/AuctionContext";
import type { AdminUser, Franchise } from "@/types/auction";
import { baseline, platformCatalogue, ruleDefaults, SUPPORT, visibleInAuction } from "@/lib/platform";
import { trackAuctions } from "./Overview";
import { DEFAULT_ROOM_ID, scoped, multiRoomEnabled, getSupabase, visitRoom } from "@/lib/supabase";
import { Platform, platformRequest, type PlatformData } from "./Platform";
import { useDesk, DeskContext, drafts, invalidSetup, newDraft, rebalance, stamp, tabs, teams, type Popup, type Tab } from "./model";
import { Actions, Badge, ModalBox, PanelTitle, Stack } from "./ui";
import { AuctionDesk, TeamDialogs } from "./Teams";
import { RulesDialog } from "./Rules";
import {applyHistory} from "./History";
import { PoolDialog } from "./Players";
import { RosterDialog } from "./Rosters";
import { stadiumSurface } from "@/lib/stadiumSurface";
import "./admin.css";
import "./desk-refresh.css";
import { TabRefresh } from "@/components/TabRefresh";
import { PauseRequests } from "@/components/PauseRequests";
import { isIPL, currency, iplTeams, iplPlayers, leagueLogo } from "@/data/ipl";

import {AccountBar} from "@/components/AccountBar";
import {SurfaceMotion} from "@/components/SurfaceMotion";

function Header({children}:{children:ReactNode}){
 const [bright]=usePreference("hammerdown.bright",false);
 const {moving}=useMotionPreference();
 return <div className="hd ad" style={stadiumSurface()} data-theme={bright?"bright":"dark"} data-motion={moving?"on":"off"}>
 <SurfaceMotion/><AccountBar/><main className="ad-main">{children}</main></div>
}

function CreateOptions({select}:{select:(ipl:boolean)=>void}) {
  return <>
    <h1>Create <em>auction</em></h1>
    <div className="ad-duo ad-create">
      <button className="ad-preset ad-green" onClick={()=>select(false)}>
        <img className="ad-psl" src="/hammerdown/psl.png" alt="HBL PSL"/>
        <strong>HBL PSL 2027</strong>
        <small>HBL PSL 2027 · SEASON 12 · PKR</small>
        <Stack items={teams}/>
        <PresetStats/>
        <span className="ad-line ad-select"><CalendarDays/>Published 27 Nov 2026<span className="ad-btn ad-go">Select <ArrowRight/></span></span>
      </button>
      <button className="ad-preset ad-green hd-ipl hd-soon" disabled>
        <img className="ad-psl" src="/ipl/ipl.png" alt="IPL"/>
        <strong>TATA IPL 2027</strong>
        <small>INDIAN PREMIER LEAGUE · MOCK AUCTION · INR</small>
        <Stack items={iplTeams}/>
        <PresetStats ipl/>
        <span className="ad-line ad-select">2026 auction pool<span className="ad-btn ad-go">Coming soon</span></span>
      </button>
    </div>
  </>;
}
function PresetStats({ipl=false}:{ipl?:boolean}){
  const desk=useDesk(), v=desk.defaults || baseline;
  return <span className="ad-wrap ad-preset-stats">{(ipl?[iplPlayers.length+" players","8 base prices","10 teams","INR 125 Cr","Squad 18–25"]:[(v.prefill?desk.catalogue?.length || 0:0)+" players","4 base prices","0 signings","Budget PKR "+v.purse+" Cr","Squad "+v.minimum+"–"+v.maximum]).map(s=><Badge key={s}>{s}</Badge>)}</span>;
}

function EditAuction({room,save,remove,ipl}:{ipl:boolean;room?:AuctionSetup;save:(name:string,start:string,before:boolean,after:boolean)=>void;remove?:()=>void}){
  const [name,setName]=useState(room?.settings.name || (ipl?"TATA IPL 2027 Auction":"HBL PSL 2027 Auction"));
  const {defaults, locked}=useDesk();
  const [before,setBefore]=useState(room?.settings.allowTradesBeforeAuction ?? defaults?.before ?? true);
  const [after,setAfter]=useState(room?.settings.allowTradesAfterAuction ?? defaults?.after ?? true);
  const [trading,setTrading]=useState(before || after);
  const last=room?.settings.scheduledStartTime;
  const local=last && Number.isFinite(Date.parse(last)) ? new Date(Date.parse(last)+5*3600000).toISOString() : "";
  const [date,setDate]=useState(local.slice(0,10));
  const [time,setTime]=useState(local.slice(11,16));
  const start=date && time ? date+"T"+time+":00+05:00" : "";
  return <ModalBox title={room?"Edit auction":"Create auction"}>
    {!room && <>
      {ipl ? <div className="ad-green ad-mini hd-ipl"><div className="ad-line"><img src="/ipl/ipl.png" className="ad-psl" alt="IPL"/><h3>TATA IPL 2027 · INR</h3></div><Stack items={iplTeams}/></div> :
      <div className="ad-green ad-mini">
        <div className="ad-line"><img src="/hammerdown/psl.png" alt="" className="ad-psl"/><div><h3>HBL PSL 2027</h3><small>HBL PSL 2027 · PKR · 8 teams</small></div></div>
        <Stack items={teams}/>
      </div>}
      <PresetStats ipl={ipl}/>
    </>}
    <label className="ad-field">Auction name<input data-focus maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
    {!room && <small>3–100 characters · unique to your dashboard</small>}
    <strong>Auction start <Badge>Required</Badge></strong>
    <div className="ad-line ad-date">
      <label className="ad-field">Date<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label className="ad-field">Time<input type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label>
      {(date||time) && <button className="ad-btn" onClick={()=>{setDate("");setTime("")}}>Clear</button>}
    </div>
    <small>{start?stamp(start):"You can change this later."} <Badge>Asia/Karachi</Badge></small>
    <fieldset className="hd-trade-window">
      {!(!!room && locked) && (
        <label><input type="checkbox" checked={trading} onChange={e=>setTrading(e.target.checked)}/> Allow trades</label>
      )}
      {(trading || (!!room && locked)) && <div className="ad-wrap">
        <label><input type="checkbox" disabled={!!room && locked} checked={before} onChange={e=>setBefore(e.target.checked)}/> Pre-auction trades</label>
        <label><input type="checkbox" checked={after} onChange={e=>setAfter(e.target.checked)}/> Post-auction trades</label>
        {!(!!room && locked) && !before && !after && <small>Select at least one trade window.</small>}
      </div>}
    </fieldset>
    <Actions label={room?"Save changes":"Create auction"} disabled={(!(!!room && locked) && trading && !before && !after) || name.trim().length<3 || !start || !Number.isFinite(Date.parse(start))} onSave={()=>save(name.trim(),start,trading && before,(!!room && locked) ? after : trading && after)}>
      {remove && <button className="ad-btn ad-danger" onClick={remove}><Trash2/>Delete auction</button>}
    </Actions>
  </ModalBox>;
}

export default function AdminPage(){
  const {adminUser,authReady,role}=useAuction();
  const router=useRouter();
  useEffect(()=>{
    if(authReady && (!adminUser || role!=="admin")) router.replace(role==="team_owner"?"/auction#dashboard":"/");
  },[authReady,adminUser,role,router]);
  if(!authReady || !adminUser || role!=="admin") return null;
  return <Workspace key={adminUser.id} user={adminUser}/>;
}

function Workspace({user}:{user:AdminUser}){
  const app=useAuction();
  const router=useRouter();
  const [platform,setPlatform]=useState<PlatformData>();
  const [platformIssue,setPlatformIssue]=useState("");
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let alive=true;
    setPlatformIssue("");
    platformRequest().then(result=>{if(alive)setPlatform(result)})
      .catch(()=>{if(alive)setPlatformIssue("Shared defaults unavailable. Using the built-in PSL catalogue and rules.")});
    return ()=>{alive=false};
  },[user.id,attempt]);
  const defaults=platform?.config || baseline;
  const catalogue=useMemo(()=>platformCatalogue(defaults),[defaults]);
  const [ipl,setIPL]=useState(false);
  const [saved,setSaved]=useState<AuctionSetup[]>([]);
  const [hosted,setHosted]=useState<{id:string;name:string;status:string}[]>([]);
  async function listHosted(){
    if(!multiRoomEnabled)return;
    const {data,error}=await getSupabase()!.from("hd_rooms").select("room_id,name:state->settings->>name,status:state->>auctionStatus").eq("host_id",user.id);
    if(error){notice(error.message);return}
    setHosted(data.map(row=>({id:row.room_id,name:row.name,status:row.status})));
  }
  const [screen,setScreen]=useState("");
  const [popup,setPopup]=useState<Popup|null>(null);
  const [tab,setTab]=useState<Tab>("Teams");
  const [feedback,notice]=useState("");
  const [next,setNext]=useState<"room"|"owner"|"viewer">("room");
  const [invites,setInvites]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState(false);
  const shared:AuctionSetup={settings:app.settings, franchises:app.franchises, players:app.players, tradeOffers:app.tradeOffers};
  const all=app.role==="admin" ? [...(shared.settings.deleted?[]:[shared]),...saved.filter(r=>r.settings.id!==shared.settings.id && !hosted.some(h=>h.id===r.settings.id))] : saved;
  const selected=all.find(r=>r.settings.id===screen);
  const room=selected || shared;
  const active=room.settings.id===shared.settings.id;
  const running=["Live","Paused"].includes(app.auctionStatus);
  const locked=active && !["Draft","Configuration","Ready"].includes(app.auctionStatus);
  const close=()=>{setPopup(null);notice("")};
  const show=(kind:Popup["kind"],opts={})=>{notice("");setPopup({kind,...opts})};
  useEffect(()=>{
    const sync=()=>{setPopup(null);setScreen(location.hash.slice(1));const last=sessionStorage.getItem(user.id+":"+location.hash);setTab(tabs.find(t=>t===last)||"Teams");notice("")};
    sync();
    window.addEventListener("hashchange",sync);
    void listHosted();
    drafts(user.id).then(rooms=>{
      setSaved(rooms);
      void trackAuctions(rooms.map(r=>r.settings.id));
    }).catch(()=>notice("Browser storage unavailable. Drafts could not be loaded."));
    return ()=>window.removeEventListener("hashchange",sync);
  },[user.id]);
  const navigate=(id="")=>{
    window.history.pushState(null,"",id?"#"+id:"/admin");
    setScreen(id);setTab(tabs.find(t=>t===sessionStorage.getItem(user.id+":"+location.hash))||"Teams");close();window.scrollTo({top:0,behavior:"instant"});
  };
  const refreshDesk=async()=>{
    if(busy)throw Error("Wait for your changes to save.");
    if(multiRoomEnabled)await listHosted();
    if((!selected || active) && (!scoped || DEFAULT_ROOM_ID))await app.refreshAuction();
    if(!selected || !active)setSaved(await drafts(user.id));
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
    if(locked && (changes.settings?.signingsLocked!==undefined && changes.settings.signingsLocked!==room.settings.signingsLocked || changes.settings?.allowTradesBeforeAuction!==undefined && changes.settings.allowTradesBeforeAuction!==room.settings.allowTradesBeforeAuction)) return notice("The auction has started.");
    const updated={...room,...changes};
    if (changes.players && (popup?.kind === "sign" || popup?.kind === "trade")) {
      // Preserve the complete catalogue and ordering when editing a filtered draft.
      const edits = new Map(changes.players.map(p=>[p.id,p]));
      updated.players = room.players.map(p=>edits.get(p.id) ?? p);
    } else if(changes.players && !locked)updated.players=applyHistory(changes.players,updated.settings);
    const result=locked ? updated : rebalance(room,updated);
    const error=!locked && invalidSetup(result);
    if(error){notice(error);return}
    if(active) app.saveSetup(result);
    else if(!await write(result)) return;
    if(!keepOpen) close();
    else notice("");
  };
  const edit=async (name:string,scheduledStartTime:string,allowTradesBeforeAuction:boolean,allowTradesAfterAuction:boolean)=>{
    const windows={allowTradesBeforeAuction,allowTradesAfterAuction};
    if(!scheduledStartTime || !Number.isFinite(Date.parse(scheduledStartTime)))return notice("Select the date and time.");
    if(all.some(r=>r.settings.id!==selected?.settings.id && r.settings.name.toLowerCase()===name.toLowerCase())) return notice("Choose a different auction name.");
    if(selected) return save({settings:{...room.settings,name,scheduledStartTime,...(locked?{allowTradesAfterAuction}:windows)}});
    if(ipl)return notice("IPL auctions are coming soon.");
    if(!platform && !platformIssue)return notice("Loading platform defaults. Please try again in a moment.");
    const seed=newDraft(shared.settings,name,scheduledStartTime);
    const settings={...seed.settings,...ruleDefaults(defaults),...windows};
    const players=defaults.prefill?applyHistory(catalogue,settings):[];
    const draft=rebalance({...seed,franchises:[]},{...seed,settings,players});
    const error=invalidSetup(draft);
    if(error)return notice(error);
    if(multiRoomEnabled){
      setBusy(true);
      const {error:problem}=await getSupabase()!.rpc("hd_create",{p_state:{...draft,auctionStatus:"Ready",
        currentPlayerIndex:-1,currentBids:[],eventLogs:[],franchiseStatuses:{},messages:[],watchlists:[],
        rtmState:null,announcementOverlay:null,isTimerRunning:false,timerExpiresAt:null,timer:settings.defaultTimerSeconds,rulePreset:settings.rulePreset}});
      setBusy(false);
      if(problem)return notice(problem.message);
      await trackAuctions([draft.settings.id]);
      visitRoom(draft.settings.id);
      return;
    }
    if(await write(draft)){
      void trackAuctions([draft.settings.id]);
      navigate(draft.settings.id);
    }
  };
  const proceed=(action:typeof next,team?:Franchise)=>{
    if(action==="room") router.push("/auction");
    else show(action,{team});
  };
  const activate=(action:typeof next,team?:Franchise)=>{
    if(app.role!=="admin") return notice("Shared auctions require database setup. Your draft is saved on this device.");
    if(action==="room" && !deskRoom.players.length){
      changeTab("Players");
      notice("Add players to open the auction room.");
      return;
    }
    if(active) return proceed(action,team);
    setNext(action);show("activate",{team});
  };
  const publish=async ()=>{
    if(running || busy) return;
    if(multiRoomEnabled){
      setBusy(true);
      const {error}=await getSupabase()!.rpc("hd_create",{p_state:{...deskRoom,
        franchises:room.franchises.map(t=>({...t,isClaimed:false,ownerName:"",claimedByUserId:undefined})),
        auctionStatus:"Ready",currentPlayerIndex:-1,currentBids:[],eventLogs:[],franchiseStatuses:{},messages:[],
        watchlists:[],rtmState:null,announcementOverlay:null,isTimerRunning:false,timerExpiresAt:null,
        timer:room.settings.defaultTimerSeconds,rulePreset:room.settings.rulePreset}});
      setBusy(false);
      if(error)return notice(error.message);
      visitRoom(room.settings.id);
      return;
    }
    if(!shared.settings.deleted && !await write(shared)) return;
    // Owner accounts are tied to franchises across the single shared room.
    const franchises=room.franchises.map(t=>{
      const existing=shared.franchises.find(f=>f.id===t.id);
      return {...t,isClaimed:!!existing?.isClaimed,ownerName:existing?.isClaimed?existing.ownerName:""};
    });
    app.saveSetup({...deskRoom,franchises});
    const target=franchises.find(t=>t.id===popup?.team?.id);
    close();proceed(next,target);
  };
  const changeTab=(t:Tab)=>{
    sessionStorage.setItem(user.id+":"+location.hash,t);
    setTab(t);
    requestAnimationFrame(()=>document.getElementById("ad-tabs")?.scrollIntoView({block:"start"}));
  };
  const setInvite=(team:string,url:string)=>setInvites(old=>({...old,[team]:url}));
  const deskRoom={...room,players:room.players.filter(p=>visibleInAuction(p,active && running ? app.currentPlayer?.id : undefined)
    && (p.status!=="upcoming" || !defaults.hidden.includes(p.id)))};
  return <Header>
    <DeskContext.Provider value={{room:deskRoom,catalogue,defaults,active,locked,show,close,save,changeTab,notice,feedback,invites,setInvite,activate,reload:selected?refreshDesk:undefined}}>
    <PauseRequests/>
    {app.roomIssue && <p className="ad-note" role="status">{app.roomIssue} <button onClick={()=>location.reload()}>Retry</button></p>}
    {platformIssue && <p className="ad-note" role="status">{platformIssue} <button onClick={()=>retry(a=>a+1)}>Retry</button></p>}
    {screen==="create" || screen==="platform" || screen==="teams" || selected ? <button className="ad-back" onClick={()=>navigate()}><ArrowLeft/> Back to dashboard</button> : null}
    {screen==="platform" && platform?.elevated ? <Platform data={platform} update={setPlatform}/> :
    screen==="create" ? <CreateOptions select={v=>{setIPL(v);show("create")}}/> : selected ? <AuctionDesk key={screen} tab={tab}/> :
      <>
        <h1>Welcome, <span>{user.name}</span></h1>
        <p className="ad-sub">{user.email}</p>
        <nav className="ad-switch">
          <button aria-pressed={screen!=="teams"} onClick={()=>navigate()}><Gavel/>My auctions</button>
          <button aria-pressed={screen==="teams"} onClick={()=>navigate("teams")}><Shield/>My teams</button>
          {user.email.toLowerCase()===SUPPORT && platform?.elevated && <button onClick={()=>navigate("platform")}><Crown/>Super admin</button>}
        </nav>
        {screen==="teams" ? <>
          <PanelTitle title="My teams"><TabRefresh label="My teams" reload={refreshDesk} disabled={busy}/></PanelTitle>
          {all.flatMap(r=>r.franchises.filter(t=>t.claimedByUserId===user.id)).length ?
            all.map(r=>r.franchises.filter(t=>t.claimedByUserId===user.id).map(t=><button className="ad-auction ad-green" key={r.settings.id+t.id} onClick={()=>navigate(r.settings.id)}>{t.name} · {r.settings.name}</button>)) :
            <div className="ad-empty ad-line"><Shield/>No teams yet. When a league invites you to own a team, it appears here.</div>}
        </> : <>
          <PanelTitle title="Auctions" count={all.length+hosted.filter(h=>h.id!==DEFAULT_ROOM_ID).length}><TabRefresh label="My auctions" reload={refreshDesk} disabled={busy}/><button className="ad-btn ad-go" onClick={()=>navigate("create")}><Plus/>Create auction</button></PanelTitle>
          {scoped && <a className="ad-btn ad-back" href="/admin?legacy=1">Open original auction dashboard <ArrowRight/></a>}
          {hosted.filter(h=>h.id!==DEFAULT_ROOM_ID).map(h=><button key={h.id} className="ad-auction ad-green ad-line" onClick={()=>visitRoom(h.id)}>
            <Gavel/><strong className="ad-grow">{h.name}</strong><Badge>{h.status}</Badge><ArrowRight/>
          </button>)}
          {all.map(r=><button className="ad-auction ad-green ad-line" key={r.settings.id} onClick={()=>navigate(r.settings.id)}>
            <img className="ad-psl" src={leagueLogo(r.settings)} alt={r.settings.season}/>
            <span className="ad-grow"><strong>{r.settings.name}</strong>
              <span className="ad-wrap"><Badge>{r===shared?app.auctionStatus:"Draft"}</Badge><CalendarDays/>{stamp(r.settings.scheduledStartTime)}<Badge>{currency(r.settings)}</Badge></span>
            </span><Stack items={r.franchises}/>{r.franchises.length} teams <ArrowRight/>
          </button>)}
        </>}
      </>}
    {popup && <>
      {(popup.kind==="create"||popup.kind==="edit") && <EditAuction ipl={selected?isIPL(selected.settings):ipl} room={selected} save={edit} remove={selected?()=>show("delete"):undefined}/>}
      {popup.kind==="delete" && selected && <ModalBox title="Delete auction"><p>{active&&running?"Finish the live auction before deleting it.":active?"Delete “"+room.settings.name+"” for everyone? This clears the player list, results and auction setup. Team accounts will be kept.":"Delete “"+room.settings.name+"” and its setup from this browser?"}</p>
        <Actions label="Delete auction" disabled={busy||(active&&(running||!app.isCloudConnected))} onSave={async()=>{
 if(active){
 const blank=newDraft(room.settings,"No active auction","");
 blank.settings.deleted=true;
 blank.franchises=blank.franchises.map(f=>{const prev=room.franchises.find(t=>t.id===f.id);return {...f,isClaimed:prev?.isClaimed,ownerName:prev?.ownerName||"",claimedByUserId:prev?.claimedByUserId}});
 if(!await app.deleteSharedAuction(blank))return notice("Could not delete this auction. Refresh and try again.");
 }
 if(await write(undefined,room.settings.id))navigate()
 }}/></ModalBox>}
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

import {useMemo, useState} from "react";
import { TabRefresh } from "@/components/TabRefresh";
import {Camera, Check, Crown, KeyRound, Plus, RotateCcw, Save, Search} from "lucide-react";
import {getSupabase} from "@/lib/supabase";
import {baseline, fields, options, catalogueGroups, validateDefaults, type Defaults} from "@/lib/platform";
import {catalogue} from "@/data/expandedPlayers";
import {DeskContext, newDraft, useDesk, type Popup, money} from "./model";
import {Overview} from "./Overview";
import {playerColors} from "@/components/PlayerIdentity";
import {PoolDialog} from "./Players";
import {Badge, PanelTitle, Photo} from "./ui";

export type PlatformData={config:Defaults;storage:string;elevated:boolean};
export async function platformRequest(config?:Defaults):Promise<PlatformData>{
  const token=(await getSupabase()?.auth.getSession())?.data.session?.access_token;
  if(!token)throw Error("Sign in again to manage defaults.");
  const response=await fetch("/api/platform",{cache:"no-store",method:config?"PUT":"GET",
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:config?JSON.stringify(config):undefined});
  const result=await response.json();
  if(!response.ok)throw Error(result.error || "Could not save defaults.");
  return result;
}

const original=new Set(catalogue.map(p=>p.id));
const editable=(p:{id:string})=>!original.has(p.id)||p.id.startsWith("psl-list-");
const missing=(p:{id:string;photoUrl:string})=>!p.photoUrl;
export function Platform({data,update}:{data:PlatformData;update:(v:PlatformData)=>void}){
  const desk=useDesk();
  const [view,selectView]=useState("Overview");
  const [draft,set]=useState(data.config);
  const [popup,show]=useState<Popup|null>(null);
  const [message,notify]=useState("");
  const [query,search]=useState("");
  const [busy,wait]=useState(false);
  const [hiddenView,viewHidden]=useState(false);
  const [limit,more]=useState(18);
  const seed=useMemo(()=>newDraft(desk.room.settings,"PSL catalogue",""),[desk.room.settings]);
  const {all,visible,hidden:held}=useMemo(()=>catalogueGroups(draft),[draft.players,draft.hidden]);
  const filtered=(hiddenView?held:visible).filter(p=>(p.name+" "+p.nationality).toLowerCase().includes(query.trim().toLowerCase()));
  const dirty=draft!==data.config;
  function change(partial:Partial<Defaults>){notify("");set(prev=>({...prev,...partial}))}
  async function publish(){
    const problem=validateDefaults(draft);
    if(problem)return notify(problem);
    wait(true);
    try{
      const saved=await platformRequest(draft);
      update(saved);set(saved.config);notify("Defaults saved to "+saved.storage+".");
    } catch(e){notify(e instanceof Error?e.message:"Could not save. Try again.")}
    finally{wait(false)}
  }
  const refresh=<TabRefresh label={view} disabled={busy} reload={async()=>{
    if(dirty)throw Error("Save or discard your edits before refreshing.");
    wait(true);
    try {
      const next=await platformRequest();
      update(next);set(next.config);notify("");
    }finally{wait(false)}
  }}/>;
  return <section className="hd-platform">
    <div className="hp-banner ad-wrap">
      <span className="hp-icon"><Crown/></span>
      <div className="ad-grow"><Badge>SUPER ADMIN · {data.storage}</Badge>
        <h1>Super Admin</h1><p>Track auctions, read feedback and manage the PSL catalogue.</p>
      </div>
      <a className="ad-btn" href="/account"><KeyRound/>Change password</a>
    </div>
    <nav className="ad-tabs hp-nav" aria-label="Super admin">
      {["Overview","Auction defaults","Player catalogue"].map(v=>
        <button key={v} aria-pressed={v===view} onClick={()=>selectView(v)}>{v}</button>)}
    </nav>
    {view==="Overview" && <Overview/>}
    {(dirty || view!=="Overview") && <div className="hp-save ad-wrap" role="status">
      <strong className="ad-grow">{message || (dirty?"Unsaved changes":"Defaults up to date")}</strong>
      <button className="ad-btn" disabled={busy || !dirty} onClick={()=>{set(data.config);notify("")}}>Discard</button>
      <button className="ad-btn ad-go" disabled={busy || !dirty} onClick={publish}><Save/>{busy?"Saving…":"Save defaults"}</button>
    </div>}
    <fieldset disabled={busy}>
    {view==="Auction defaults" && <>
    <PanelTitle title="Auction defaults">{refresh}<button className="ad-btn" onClick={()=>change({...baseline,players:draft.players,hidden:draft.hidden})}><RotateCcw/>Reset rules</button></PanelTitle>
    <div className="hp-fields">
      {(Object.keys(fields) as (keyof typeof fields)[]).map(k=>{
        const [label,min,max]=fields[k];
        return <label className="ad-field" key={k}>{label}
          <input type="number" min={min} max={max} step={k==="purse"?0.01:1}
            value={Number.isFinite(draft[k])?draft[k]:""} onChange={e=>change({[k]:e.target.valueAsNumber})}/>
        </label>
      })}
      {(Object.keys(options) as (keyof typeof options)[]).map(k=>
        <button key={k} className="ad-btn" aria-pressed={draft[k]} onClick={()=>change({[k]:!draft[k]})}>
          {draft[k]?<Check/>:"Off · "}{options[k]}
        </button>)}
    </div>
    <p className="ad-sub">Saved rules apply to new PSL auctions. Existing rooms keep their own settings.</p>
    </>}
    {view==="Player catalogue" && <>
    <PanelTitle title="Player catalogue" count={visible.length}>
      {refresh}
      <div className="ad-line"><Search/><input type="search" placeholder="Name or country" aria-label="Find a player" value={query} onChange={e=>{search(e.target.value);more(18)}}/></div>
      <button className="ad-btn" onClick={()=>show({kind:"photos"})}><Camera/>Fill missing photos</button>
      <button className="ad-btn ad-go" onClick={()=>show({kind:"player"})}><Plus/>Add player</button>
    </PanelTitle>
    <div className="ad-switch" role="group" aria-label="Catalogue visibility">
      {["Available","Hidden players"].map((name,i)=><button key={name} aria-pressed={hiddenView===!!i}
        onClick={()=>{viewHidden(!!i);search("");more(18)}}>{name} <Badge>{i?held.length:visible.length}</Badge></button>)}
    </div>
    <p className="ad-sub">{hiddenView?"Missing portraits are held back until a photo is added. Manually hidden players must also be restored.":"Changes apply to new catalogues. Existing auctions keep their squads."}</p>
    <div className="hp-players">
      {filtered.slice(0,limit).map(p=>{
        const hidden=draft.hidden.includes(p.id);
        return <article key={p.id} className="ad-line hd-player-card hd-sweep" style={playerColors(p)} data-hidden={hiddenView}>
          <Photo p={p}/><div className="ad-grow"><strong>{p.name}</strong><small>{p.nationality} · {money(p.basePrice)}</small>
            <small>{p.primaryRole}{p.isUncapped && !p.isOverseas && <span className="hp-uncapped">✦ Uncapped</span>}</small>
            {hiddenView && <small>{hidden?"Hidden by admin":"Awaiting photo"} · {p.id}</small>}</div>
          {editable(p) && <button className="ad-btn" onClick={()=>show({kind:"player",player:p})}>Edit</button>}
          {original.has(p.id) && (!hiddenView||hidden) && <button className="ad-btn" onClick={()=>change({hidden:hidden?draft.hidden.filter(id=>id!==p.id):[...draft.hidden,p.id]})}>{hidden?"Restore":"Hide"}</button>}
        </article>
      })}
    </div>
    {filtered.length===0 && <p>No matching players</p>}
    {filtered.length>limit && <button className="ad-btn" onClick={()=>more(limit+36)}>Show more · {filtered.length-limit} left</button>}
    </>}
    </fieldset>
    {popup && <DeskContext.Provider value={{...desk,canFillPhoto:missing,active:false,locked:false,room:{...seed,players:all},
      close:()=>{show(null);notify("")},feedback:message,notice:notify,save:({players},keep)=>{
        if(!players)return;
        const id=popup.player?.id;
        const previous=new Map(all.map(p=>[p.id,p]));
        const added=players.filter(p=>!original.has(p.id) || p.id===id ||
          p.photoUrl!==previous.get(p.id)?.photoUrl || draft.players.some(c=>c.id===p.id));
        const hidden=id && original.has(id) && !players.some(p=>p.id===id)?Array.from(new Set([...draft.hidden,id])):draft.hidden;
        change({players:added,hidden});
        if(!keep)show(null);
      }}}>
      <PoolDialog popup={popup}/>
    </DeskContext.Provider>}
  </section>;
}

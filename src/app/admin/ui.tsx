import { useEffect, useRef, useState, type ReactNode } from "react";
import { PlayerPortrait } from "@/components/PlayerPortrait";
import { TabRefresh } from "@/components/TabRefresh";
import { CountryFlag } from "@/components/PlayerIdentity";
import { currency } from "@/data/ipl";
import { leagueMoney } from "./model";
import { Check, Minus, Plus, X } from "lucide-react";
import type { Franchise, Player } from "@/types/auction";
import { colors, money, teamName, useDesk } from "./model";

export function Crest({team}:{team:Franchise}) {
  return <span className="ad-crest" style={colors(team)} title={teamName(team)}><img alt={teamName(team)} src={team.logo}/></span>;
}
export function Stack({items}:{items:Franchise[]}) {
  return <span className="ad-stack">{items.map(team=><Crest key={team.id} team={team}/>)}</span>;
}
export function Photo({p}:{p:Player}) {
  return <span className="ad-face"><PlayerPortrait player={p}/><CountryFlag player={p}/></span>;
}
export function Badge({children}:{children:ReactNode}) {
  return <span className="ad-badge">{children}</span>;
}
export function PanelTitle({title,count,children}:{title:string;count?:number|string;children?:ReactNode}) {
  const reload=useDesk()?.reload;
  return <div className="ad-line ad-title"><h2>{title}{count!==undefined && <Badge>{count}</Badge>}</h2>
    {reload && <TabRefresh label={title} reload={reload}/>}
    {children}
  </div>;
}
export function ModalBox({title,children,wide=false,onClose}:{title:string;children:ReactNode;wide?:boolean;onClose?:()=>void}) {
  const desk = useDesk();
  const close=onClose??desk.close,feedback=onClose?"":desk.feedback;
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-focus]")?.focus({preventScroll:true});
    return ()=>dialog.close();
  },[]);
  return <dialog aria-label={title} ref={ref} className={"ad-dialog"+(wide?" ad-wide":"")} onCancel={close}
    onClick={e=>{if(e.target===e.currentTarget) close()}}>
    <div className="ad-body">
      <header className="ad-line"><h2>{title}</h2><button type="button" className="ad-btn ad-square" aria-label="Close" onClick={close}><X/></button></header>
      {children}
      {feedback && <p role="alert" className="ad-note">{feedback}</p>}
    </div>
  </dialog>;
}
export function Actions({label,onSave,disabled=false,children}:{label:string;onSave:()=>void;disabled?:boolean;children?:ReactNode}) {
  const {close}=useDesk();
  return <div className="ad-actions">{children}<button type="button" className="ad-btn ad-cancel" onClick={close}>Cancel</button>
    <button type="button" className="ad-btn ad-go" disabled={disabled} onClick={onSave}><Check/>{label}</button></div>;
}
export function Amount({label,value,set,optional=false,focus=false}:{label:string;value:number;set:(n:number)=>void;optional?:boolean;focus?:boolean}) {
  const {room:{settings}}=useDesk();
  const money=leagueMoney(settings);
  const [factor,unit]=useState(value>=1e7 && value%1e5===0?1e7:1e5);
  return <div className="ad-field">
    <strong>{label}</strong>
    <div className="ad-amount"><span>{currency(settings)}</span>
      <input key={factor} data-focus={focus||undefined} type="number" step=".01" min={optional?0:.01} aria-label={label}
        defaultValue={value ? value/factor : ""} onChange={e=>set(e.target.validity.valid ? Math.round(Number(e.target.value)*factor) : -1)}/>
      {[1e5,1e7].map(n=><button key={n} aria-pressed={factor===n} type="button" onClick={()=>unit(n)}>{n===1e5?"L":"Cr"}</button>)}
    </div>
    <small>{factor===1e5?"Lakh":"Crore"}, up to 2 decimals {value>0 && <b> · {money(value)}</b>}{value<0 && " · Invalid amount"}</small>
  </div>;
}
export function Stepper({label,value,set,min=0,max=50,enabled,toggle}:{label:string;value:number;set:(n:number)=>void;min?:number;max?:number;enabled?:boolean;toggle?:(v:boolean)=>void}) {
  const change=(n:number)=>set(Math.min(max,Math.max(min,Math.trunc(n))));
  return <div className="ad-field">
    <label>{toggle && <input type="checkbox" checked={enabled} onChange={e=>toggle(e.target.checked)}/>}{label}</label>
    <div className="ad-step">
      <button type="button" disabled={enabled===false || value<=min} onClick={()=>change(value-1)} aria-label={"Decrease "+label}><Minus/></button>
      <input aria-label={label} disabled={enabled===false} type="number" min={min} max={max} value={value} onFocus={e=>e.target.select()} onChange={e=>change(+e.target.value)}/>
      <button type="button" disabled={enabled===false || value>=max} onClick={()=>change(value+1)} aria-label={"Increase "+label}><Plus/></button>
    </div>
  </div>;
}

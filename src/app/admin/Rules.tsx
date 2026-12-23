import {leagueMoney} from "./model";
import {useAuction} from "@/context/AuctionContext";
import { useState, type ReactNode } from "react";
import { FileSignature, PencilLine, Plus, Tags, Trash2, TrendingUp, Users, Wallet } from "lucide-react";
import { limits, money, signed, tint, useDesk, type Popup } from "./model";
import { Actions, Amount, Badge, ModalBox, PanelTitle, Stack, Stepper } from "./ui";
import type { AuctionSettings } from "@/types/auction";

function Formation({s}:{s:AuctionSettings}){
  const money=leagueMoney(s);
  const {room:{players:p,franchises}}=useDesk();
  const l=limits(s);
  const checks:[string,number,number][]=[
    ["players",s.minSquadSize,p.length],["overseas players",l.min,p.filter(x=>x.isOverseas).length],
    ["uncapped players",s.minUncappedU23Squad,p.filter(x=>x.isUncapped).length]
  ];
  return <>
    <div className="ad-dots">{Array.from({length:s.maxSquadSize},(_,i)=><i key={i} style={{background:i>=s.minSquadSize?"transparent":i<l.min?"#58decb":i<l.min+s.minUncappedU23Squad?"#ffca65":"#ceb0ff"}}/>)}</div>
    <small>Each place still to fill holds back <b>{money(l.tiers[0].price)}</b> (the lowest base price)</small>
    {checks.map(([name,n,count])=>count<n*franchises.length && <p className="ad-note" key={name}>ⓘ {franchises.length} teams need at least {n*franchises.length} {name}. This auction has {count}.</p>)}
  </>;
}
function Rule({title,tone,value,children,kind}:{title:string;tone:string;value:string;children:ReactNode;kind:"budget"|"squad"|"limits"|"tier"}){
  const {show,locked}=useDesk();
  const {role}=useAuction();
  const Icon={budget:Wallet,squad:Users,limits:FileSignature,tier:Tags}[kind];
  return <section className="ad-rule hd-sweep" style={tint(tone)}>
    <span className="ad-rule-icon"><Icon/></span>
    <div className="ad-grow"><small>{title}</small><h3>{value}</h3>{children}</div>
    {role==="admin"&&<button className="ad-btn" disabled={locked} onClick={()=>show(kind)}>{kind==="tier"?<><Plus/>Add base price</>:<><PencilLine/>Edit</>}</button>}
  </section>;
}
export function Rules(){
  const {role}=useAuction();
  const {room:{settings:s,franchises,players},show,changeTab,locked}=useDesk();
  const money=leagueMoney(s);
  const l=limits(s);
  const count=players.filter(signed).length;
  return <>
    <PanelTitle title="Rules" count="4/4"/>
    <Rule title="Budget" tone="#ffc655" value={money(s.totalPursePerTeam)} kind="budget">
      <p><Stack items={franchises}/> Each of the {franchises.length} teams</p>
      <p>Plus <b>{money(l.bonus)}</b> for a team with a purse-paid direct signing</p>
      <p>Up to <b>{money(Math.max(0,s.totalPursePerTeam-(s.minSquadSize-1)*l.tiers[0].price))}</b> for a team’s first player</p>
    </Rule>
    <Rule title="Squad formation" tone="#bf91fc" value={s.minSquadSize+"–"+s.maxSquadSize+" players"} kind="squad">
      <Badge>✈ Overseas {l.min}–{l.max}</Badge> <Badge>🌟 Uncapped · at least {s.minUncappedU23Squad}</Badge>
      <Formation s={s}/>
    </Rule>
    <Rule title="Pre-auction signings" tone="#5ae7ac" value={"Up to "+l.total+" per team"} kind="limits">
      <Badge>🔒 Retained · up to {l.retained}</Badge> <Badge>✍ Direct signing · up to {l.direct}</Badge>
      <p>{l.direct-l.extra} purse-paid · {l.extra} additional direct signings</p>
      <p><Stack items={franchises}/>{count?count+" signed":"No players signed yet"}<button onClick={()=>changeTab("Pre-auction signings")}>Open pre-auction signings →</button></p>
    </Rule>
    <div className="ad-prices" id="bid-settings">
      <Rule title="Base prices" tone="#83d5ff" value={l.tiers.length+" base prices"} kind="tier">
        <p>{money(l.tiers[0].price)} to {money(l.tiers[l.tiers.length-1].price)}</p>
      </Rule>
      {l.tiers.map(({price,increment},i)=><div className="ad-line ad-tier" key={price}>
        <strong>{money(price)}</strong>
        <span className="ad-grow"><TrendingUp/> <b>+{money(increment)}</b> per bid, {l.tiers[i+1]?"up to "+money(l.tiers[i+1].price):"and above"}</span>
        <small>{players.filter(p=>p.basePrice===price).length} players</small>
        {role==="admin"&&<button disabled={locked} aria-label={"Edit "+money(price)} className="ad-btn ad-square" onClick={()=>show("tier",{price})}><PencilLine/></button>}
      </div>)}
    </div>
  </>;
}

export function RulesDialog({popup:{kind,price:original}}:{popup:Popup}){
  const {room:{settings:s,players,franchises},save,notice}=useDesk();
  const money=leagueMoney(s);
  const base=limits(s);
  const [form,setForm]=useState(s);
  const change=(values:Partial<AuctionSettings>)=>setForm({...form,...values});
  const [price,setPrice]=useState(original||0);
  const [increment,setIncrement]=useState(base.tiers.find(t=>t.price===original)?.increment||0);
  const l=limits(form);
  if(kind==="budget") return <ModalBox title="Budget">
    <Amount label="Budget for each team" focus value={form.totalPursePerTeam} set={n=>change({totalPursePerTeam:n,directSigningBonus:l.bonus})}/>
    <div className="ad-line ad-inset"><Stack items={franchises}/> Same for all {franchises.length} teams · {money(form.totalPursePerTeam*franchises.length)} in total</div>
    <Amount label="Extra budget for a purse-paid direct signing" optional value={l.bonus} set={n=>change({directSigningBonus:n})}/>
    <p>Added once while the team has a purse-paid direct signing. Additional direct signings have no effect on the purse. Leave empty for none.</p>
    <Actions label="Save budget" disabled={form.totalPursePerTeam<=0 || l.bonus<0} onSave={()=>save({settings:{...form,maxQualifyingPurse:form.totalPursePerTeam+l.bonus}})}/>
  </ModalBox>;
  if(kind==="tier"){
    const update=(remove=false)=>{
      const other=base.tiers.filter(t=>t.price!==original);
      if(remove && players.some(p=>p.basePrice===original))return notice("Move the players using this base price to another price first.");
      if(!remove && other.some(t=>t.price===price))return notice("That base price already exists.");
      const basePrices=remove?other:[...other,{price,increment}].sort((a,b)=>a.price-b.price);
      save({settings:{...s,basePrices},players:players.map(p=>!remove && p.basePrice===original?{...p,basePrice:price,currentPrice:p.status==="upcoming"?price:p.currentPrice}:p)});
    };
    return <ModalBox title={original?"Edit base price":"Add base price"}>
      <Amount label="Base price" focus value={price} set={setPrice}/>
      <Amount label="Bid increase" value={increment} set={setIncrement}/>
      {price>0 && increment>0 && <p className="ad-inset">↗ Bids from {money(price)} rise by {money(increment)}</p>}
      <Actions label={original?"Save base price":"Add base price"} disabled={price<=0||increment<=0} onSave={()=>update()}>
        {original && <button className="ad-btn ad-danger" disabled={base.tiers.length===1} onClick={()=>update(true)}><Trash2/>Remove</button>}
      </Actions>
    </ModalBox>;
  }
  if(kind==="squad")return <ModalBox title="Squad formation">
    <section className="ad-inset" style={tint("#c6a3ff")}><h3><Users/>Squad size</h3>
      <div className="ad-duo">
        <Stepper label="Minimum players" value={form.minSquadSize} min={1} set={n=>change({minSquadSize:n})}/>
        <Stepper label="Maximum players" value={form.maxSquadSize} min={1} set={n=>change({maxSquadSize:n})}/>
      </div>
    </section>
    <section className="ad-inset" style={tint("#5adaca")}><h3>✈ Overseas players</h3>
      <div className="ad-duo">
        <Stepper label="At least" enabled={l.min>0} toggle={yes=>change({minOverseasSquad:yes?1:0})} value={l.min} set={n=>change({minOverseasSquad:n})}/>
        <Stepper label="At most" enabled={l.max<form.maxSquadSize} toggle={yes=>change({maxOverseasSquad:yes?Math.min(7,form.maxSquadSize-1):form.maxSquadSize})} value={l.max} set={n=>change({maxOverseasSquad:n})}/>
      </div>
    </section>
    <section className="ad-inset" style={tint("#ffca65")}><h3>🌟 Uncapped players</h3>
      <div className="ad-duo"><Stepper label="At least" enabled={form.minUncappedU23Squad>0} toggle={yes=>change({minUncappedU23Squad:yes?1:0})} value={form.minUncappedU23Squad} set={n=>change({minUncappedU23Squad:n})}/></div>
    </section>
    <Formation s={form}/><Actions label="Save squad rules" onSave={()=>save({settings:{...form,minOverseasSquad:l.min,maxOverseasSquad:l.max}})}/>
  </ModalBox>;
  if(kind==="limits") return <ModalBox title="Pre-auction signings">
    <section className="ad-inset"><h3><Users/>Squad before the auction</h3><div className="ad-duo"><Stepper label="At most per team, retained and direct together" value={l.total} set={n=>change({maxSignings:n})}/></div></section>
    <section className="ad-inset" style={tint("#54e1b8")}><h3>🔒 Retained</h3><div className="ad-duo"><Stepper label="At most per team" value={l.retained} set={n=>change({maxRetentions:n,allowRetentions:n>0,maxSignings:l.total})}/></div></section>
    <section className="ad-inset" style={tint("#ed8fbc")}><h3>✍ Direct signings</h3>
      <div className="ad-duo"><Stepper label="At most per team" value={l.direct} set={n=>change({maxDirectForeignSignings:n,maxSignings:l.total})}/></div>
      <div className="ad-duo"><Stepper label="Of these, additional direct signings" value={l.extra} set={n=>change({maxAdditionalSignings:n})}/>
        <small>{l.direct-l.extra} purse-paid · {l.extra} Additional DS</small></div>
    </section>
    <div className="ad-inset"><Stack items={franchises}/><p>Each team can bring up to {l.total} players into the auction.</p></div>
    <Actions label="Save signing limits" onSave={()=>save({settings:form})}/>
  </ModalBox>;
  if(kind==="lock")return <ModalBox title={s.signingsLocked?"Unlock signings":"Lock signings"}>
    <p className="ad-inset" style={tint("#ffcb65")}>{s.signingsLocked?"Allow owners to edit pre-auction signings again?":"🔒 Owners can no longer add, change or remove their signings. Unlock any time before the start."}</p>
    <Actions label={s.signingsLocked?"Unlock signings":"Lock signings"} onSave={()=>save({settings:{...s,signingsLocked:!s.signingsLocked}})}/>
  </ModalBox>;
  return null;
}

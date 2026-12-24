import {useEffect, useState} from "react";
import {ArrowLeft, ArrowRight, Gavel, RefreshCw, Shield, Star, Users} from "lucide-react";
import {getSupabase} from "@/lib/supabase";
import {Badge, PanelTitle} from "./ui";

type Review = {name:string; role:string; rating:number; body:string; submitted_at:string; featured:boolean};
type Summary = {
  users:number; confirmed:number; owners:number; hosts:number; auctions:number;
  live:number; average:number|null; ratings:number; reviews:Review[];
};

// Drafts stay in IndexedDB. Only the auction IDs are needed for a unique count.
export async function trackAuctions(ids:string[]){
  const client=getSupabase();
  if(!client)return;
  const valid=Array.from(new Set(ids.filter(id=>/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id))));
  for(let i=0;i<valid.length;i+=100){
    const {error}=await client.rpc("psl_track_auction_ids",{ids:valid.slice(i,i+100)});
    if(error) return; // The next dashboard visit retries from the saved drafts.
  }
}

export function Overview(){
  const [data,setData]=useState<Summary>();
  const [page,setPage]=useState(0);
  const [refresh,retry]=useState(0);
  const [loading,wait]=useState(true);
  const [failed,fail]=useState(false);
  useEffect(()=>{
    let alive=true;
    const load=async()=>{
      wait(true);fail(false);
      try{
        const result=await getSupabase()?.rpc("psl_platform_overview",{page_index:page});
        if(!result?.data || result.error)throw Error();
        if(alive)setData(result.data);
      }catch{if(alive)fail(true)}
      finally{if(alive)wait(false)}
    };
    void load();
    return ()=>{alive=false};
  },[page,refresh]);
  return <section aria-busy={loading} className="hp-overview">
    <PanelTitle title="Platform overview">
      <button className="ad-btn" disabled={loading} onClick={()=>retry(n=>n+1)}><RefreshCw/>{loading?"Updating…":"Refresh"}</button>
    </PanelTitle>
    {failed && <p role="alert" className="ad-note">Couldn't refresh the dashboard. Check your connection and try again.</p>}
    {data && <>
      <div className="hp-metrics">
        <article><Users/><span>Registered users</span><b>{data.users}</b><small>{data.confirmed} confirmed emails</small></article>
        <article><Gavel/><span>Auctions created</span><b>{data.auctions}</b><small>{data.live} live now</small></article>
        <article><Shield/><span>Team owners</span><b>{data.owners}</b><small>{data.hosts} auctioneer accounts</small></article>
        <article><Star/><span>Average rating</span><b>{data.average?.toFixed(1) ?? "—"} <small>/ 5</small></b><small>{data.ratings} reviews</small></article>
      </div>
      <p className="ad-sub">Each auction counts once. Older local drafts count when their auctioneer next opens the dashboard.</p>
      <PanelTitle title="Community reviews" count={data.ratings}/>
      {!data.ratings && <p className="ad-empty">Feedback from auctioneers, owners and spectators will appear here.</p>}
      <div className="hp-reviews">
        {data.reviews.map((r,i)=><article key={r.submitted_at+i}>
          <div className="ad-line"><span className="hp-initial">{r.name[0]?.toUpperCase()}</span>
            <div className="ad-grow"><strong>{r.name}</strong><small>{r.role} · {new Date(r.submitted_at).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}</small></div>
            <Badge>{r.featured?"Published":"Private"}</Badge>
          </div>
          <div className="hp-stars" aria-label={r.rating+" out of 5 stars"}>{"★".repeat(r.rating)}<span>{"☆".repeat(5-r.rating)}</span></div>
          <p>{r.body||"Rating only"}</p>
        </article>)}
      </div>
      {(page>0 || data.ratings>6) && <div className="ad-actions">
        <button className="ad-btn" disabled={loading||!page} onClick={()=>setPage(page-1)}><ArrowLeft/> Previous</button>
        {page+1} / {Math.ceil(data.ratings/6)}
        <button className="ad-btn" disabled={loading||6*(page+1)>=data.ratings} onClick={()=>setPage(page+1)}>Next <ArrowRight/></button>
      </div>}
    </>}
  </section>;
}

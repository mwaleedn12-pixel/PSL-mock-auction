import { useEffect, useRef, useState } from "react";
import { getSupabase } from "@/lib/supabase";

// Only a mounted auction room counts. Multiple tabs for one franchise count once.
type Visit = {id:string; team:string; entered:boolean; timestamp:number};
type Session = {team?:string; host?:boolean; ready?:boolean; since?:number};
// Keep a small per-auction display history across navigation and refreshes.
// Attendance lights always come from the socket, never from this cache.
const historyKey=(id:string)=>"hammerdown.room.visits."+id;
function readVisits(id:string):Visit[]{
  try{
    const rows=JSON.parse(localStorage.getItem(historyKey(id)) || "[]");
    if(!Array.isArray(rows))return [];
    return rows.filter(v=>v && typeof v.id==="string" && v.id.startsWith("visit-") &&
      typeof v.team==="string" && v.team.length<100 && typeof v.entered==="boolean" &&
      Number.isFinite(v.timestamp) && v.timestamp<=Date.now()).slice(0,24);
  }catch{return []}
}
export function useRoomPresence(auction: string, team?: string, host=false) {
  const [visits,setVisits]=useState<Visit[]>([]);
  const [people, setPeople] = useState(0);
  const [present, setPresent] = useState<Set<string>>(() => new Set());
  const [ready, setReady] = useState<Set<string>>(()=>new Set());
  const [joined,setJoined]=useState(false);
  const [sending,setSending]=useState(false);
  const [issue,setIssue]=useState("");
  const update=useRef<((value:boolean)=>Promise<void>) | null>(null);
  useEffect(() => {
    const history=auction?readVisits(auction):[];
    setVisits(history);
    setPeople(0);
    setReady(new Set());
    setPresent(new Set());
    setJoined(false);
    setSending(false);
    setIssue("");
    const db = getSupabase();
    if (!auction || !db) return;
    let stopped = false;
    const members=new Set<string>();
    const leaving=new Map<string,ReturnType<typeof setTimeout>>();
    const record=(key:string,entered:boolean,timestamp=Date.now())=>{
      const team=key.slice(1);
      const visit={id:"visit-"+key+"-"+Number(entered)+"-"+timestamp,team,entered,timestamp};
      const latest=history.find(row=>row.team===team);
      if(latest?.id===visit.id || (latest?.entered && entered && timestamp<=latest.timestamp))return;
      history.unshift(visit);
      history.splice(24);
      setVisits(history.slice());
      try{localStorage.setItem(historyKey(auction),JSON.stringify(history))}catch{/* Storage can be disabled. */}
    };
    function reconcile(sessions:Session[]){
      // A presence update can send leave + join on a ready toggle. Compare
      // logical seats, not individual tabs or raw socket events.
      const seats=new Map<string,number>();
      const now=Date.now();
      for(const s of sessions){
        const key=typeof s.team==="string" && s.team ? "t"+s.team : s.host===true ? "h" : "";
        if(!key)continue;
        const since=typeof s.since==="number" && s.since>0 ? s.since : now;
        seats.set(key,Math.min(seats.get(key)??now,since));
      }
      seats.forEach((since,key)=>{
        clearTimeout(leaving.get(key));
        leaving.delete(key);
        if(!members.has(key))record(key,true,since);
        members.add(key);
      });
      members.forEach(key=>{
        if(seats.has(key)||leaving.has(key))return;
        leaving.set(key,setTimeout(()=>{
          leaving.delete(key);
          if(!stopped && members.delete(key))record(key,false,now);
        },1500));
      });
    }
    function cancelDepartures(){
      leaving.forEach(timer=>clearTimeout(timer));
      leaving.clear();
    }
    let channel: ReturnType<typeof db.channel> | undefined;
    function connect() {
      if (stopped || channel || !db) return;
      const room = db.channel("hd-lobby:" + auction);
      const since=Date.now();
      let connected=false;
      channel = room;
      room
        .on("presence", { event: "sync" }, () => {
          if (room !== channel || !connected) return;
          const sessions = Object.values(
            room.presenceState<Session>(),
          ).flat();
          reconcile(sessions);
          setPeople(sessions.length);
          const online = sessions
            .map((v) => v.team)
            .filter((id): id is string => !!id);
          setPresent(new Set(online));
          setReady(new Set(sessions.flatMap(v=>v.team && v.ready===true?[v.team]:[])));
        })
        .subscribe((status) => {
          if (room !== channel) return;
          if (status === "SUBSCRIBED") {
            connected=true;
            const track=async(value:boolean)=>{
              setSending(true);
              setIssue("");
              try {
                const result=await room.track({ team:team || "",host,ready:value,since });
                if(room!==channel)return;
                if(result!=="ok")throw Error();
                setJoined(true);
              }catch{
                if(room===channel)setIssue("Couldn't update attendance. Try again.");
              }finally{if(room===channel)setSending(false)}
            };
            update.current=track;
            void track(false);
          } else {
            connected=false;
            cancelDepartures();
            update.current=null;
            setJoined(false);
            setReady(new Set());
            setPresent(new Set());
            setPeople(0);
          }
        });
    }
    function leave() {
      cancelDepartures();
      update.current=null;
      const current = channel;
      channel = undefined;
      if (current && db) void db.removeChannel(current);
    }
    connect();
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", connect);
    return () => {
      stopped = true;
      leave();
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", connect);
    };
  }, [auction, team,host]);
  return {present,people,ready,issue,sending,joined,visits,
    toggleReady:()=>{if(team && !sending)void update.current?.(!ready.has(team))}};
}

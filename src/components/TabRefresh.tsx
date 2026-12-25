import { useEffect, useRef, useState } from "react";
import { Check, RefreshCw, AlertCircle } from "lucide-react";

export function TabRefresh({ label, reload, disabled=false }: {
  label:string; reload:()=>Promise<void>; disabled?:boolean;
}) {
  const [state,setState]=useState<"idle"|"busy"|"done"|"error">("idle");
  const [error,report]=useState("");
  const request=useRef(0);
  useEffect(()=>()=>{request.current++},[label]);
  useEffect(()=>{
    setState("idle");
    report("");
  },[label]);
  useEffect(()=>{
    if(state!=="done" && state!=="error")return;
    const timeout=setTimeout(()=>setState("idle"),state==="done"?2200:6000);
    return ()=>clearTimeout(timeout);
  },[state]);
  async function refresh(){
    if(state==="busy" || disabled)return;
    const id=++request.current;
    setState("busy");
    try {
      await reload();
      if(request.current===id)setState("done");
    } catch(e){
      if(request.current!==id)return;
      report(e instanceof Error ? e.message : "Could not refresh. Try again.");
      setState("error");
    }
  }
  const Icon=state==="done"?Check:state==="error"?AlertCircle:RefreshCw;
  return <>
    <button type="button" className="ad-btn hd-tab-refresh" data-state={state} disabled={disabled||state==="busy"}
      title={"Refresh "+label} aria-label={"Refresh "+label} aria-busy={state==="busy"} onClick={refresh}>
      <Icon size={17}/><span>{state==="busy"?"Updating":state==="done"?"Updated":state==="error"?"Retry":"Refresh"}</span>
    </button>
    <span className={state==="error"?"hd-refresh-error":"sr-only"} role="status">
      {state==="error"?error:state==="done"?label+" refreshed":""}
    </span>
  </>;
}

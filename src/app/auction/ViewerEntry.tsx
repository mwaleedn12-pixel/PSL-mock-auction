import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Radio, Link2 } from "lucide-react";
import { HammerdownFrame } from "@/components/HammerdownFrame";
import { matchesViewerInvite, viewerLink } from "@/lib/viewer";
import { multiRoomEnabled, scoped, getSupabase } from "@/lib/supabase";
import type { AuctionSettings } from "@/types/auction";

export function ViewerEntry({ settings, issue }: { settings: AuctionSettings; issue?: string }) {
  const [error, setError] = useState("");
  const expired = typeof window!=="undefined" && new URLSearchParams(window.location.search).has("auction");
  return <HammerdownFrame home={false} onSignIn={() => location.assign("/")} onSignUp={() => location.assign("/#signup")}>
    <main className="hd-access hd-invite">
      <section className="hd-card hd-viewer-gate">
        <div className="hd-pass"><span><Radio size={20}/></span>SPECTATOR ACCESS</div>
        <h1>Watch live<span>.</span></h1>
        <p className="hd-description">Enter the room code or paste the viewer link shared by your auctioneer.</p>
        <form onSubmit={async event => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get("invite")).trim();
          if(multiRoomEnabled && (scoped || !matchesViewerInvite(value,settings,location.origin))){
            let id="";
            try{
              const url=new URL(value);
              if(url.origin===location.origin && url.pathname==="/auction" && url.searchParams.get("role")==="spectator")
                id=url.searchParams.get("auction")||"";
            }catch{
              const result=await getSupabase()?.rpc("hd_code",{code:value});
              id=result?.data||"";
            }
            if(!/^[a-f0-9-]{36}$/i.test(id))return setError("Check the auction code or viewer link.");
            location.replace(viewerLink({id,roomCode:""},location.origin,true));return;
          }
          if (!matchesViewerInvite(value, settings, location.origin)) {
            setError("That invitation doesn’t match the active auction. Check the link or code.");
            return;
          }
          location.replace(viewerLink(settings, location.origin));
        }}>
          <div className="hd-field">
            <label htmlFor="viewer-input">Viewer link or room code</label>
            <div><Link2 size={18}/><input id="viewer-input" name="invite" required maxLength={2048}
              autoComplete="off" spellCheck={false} placeholder="Paste link or enter code" onInput={()=>setError("")}/></div>
          </div>
          {issue ? <p className="hd-message" role="alert">{issue}</p> :
            (error || expired) && <p className="hd-message" role="alert">{error || "That auction is no longer active. Ask for the latest invitation."}</p>}
          {issue ? <button type="button" className="hd-cta" onClick={()=>location.reload()}>Reconnect</button> :
            <button className="hd-cta">Enter as spectator <ArrowRight size={18}/></button>}
        </form>
        <div className="hd-links"><Link href="/">← Back to sign in</Link><Link href="/join">Join a team →</Link></div>
      </section>
    </main>
  </HammerdownFrame>;
}

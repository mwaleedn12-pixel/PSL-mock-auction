"use client";
import { useState } from "react";
import { Check, Copy, Mail, ExternalLink } from "lucide-react";
import { useAuction } from "@/context/AuctionContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { FranchiseLogo } from "./FranchiseLogo";

function Share({ link, code, team }: { link: string; code: string; team?: string }) {
  const [copied, setCopied] = useState("");
  const { settings } = useAuction();
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
    } catch {
      setCopied("manual");
    }
  }
  const subject = team ? "Manage " + team + " in " + settings.name : "Watch " + settings.name;
  const text =
    (team
      ? "You’re invited to manage " +
        team +
        ". Open the private link and enter your name within 72 hours. Please don’t forward it."
      : "Follow the auction and squads with this read-only link.") +
    "\n\n" +
    link +
    "\n\n" +
    (team ? "Private" : "Viewer") +
    " code: " +
    code;
  const label = team ? "Private" : "Viewer";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <b className="break-all">
          {label} code &nbsp; {code}
        </b>
        <button className="text-link" onClick={() => copy(code)}>
          {copied === code ? "Copied" : "Copy code"}
        </button>
      </div>
      <input
        className="field"
        readOnly
        aria-label={label + " link"}
        value={link}
        onFocus={(e) => e.target.select()}
      />
      <div className="flex flex-wrap gap-2">
        <button className="action" onClick={() => copy(link)}>
          {copied === link ? <Check size={16} /> : <Copy size={16} />}
          {copied === link ? "Copied" : "Copy link"}
        </button>
        <a
          className="quiet"
          href={"mailto:?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(text)}
        >
          <Mail size={16} />
          Email invite
        </a>
        {!isSupabaseConfigured() && (
          <a className="quiet" target="_blank" rel="noopener noreferrer" href={link}>
            Test in new tab <ExternalLink size={15} />
          </a>
        )}
      </div>
      {copied === "manual" && (
        <p role="status">Clipboard unavailable. Select and copy the link or code above.</p>
      )}
    </div>
  );
}
export function Invitations() {
  const a = useAuction();
  const [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const [codes, setCodes] = useState<Record<string, string>>({});
  if (a.role !== "admin") return null;
  const viewer =
    location.origin + "/auction?role=spectator&room=" + encodeURIComponent(a.settings.roomCode);
  return (
    <div className="space-y-4">
      <section className="panel space-y-4">
        <h2>
          Franchise owners · {a.franchises.filter((f) => f.isClaimed).length}/{a.franchises.length} joined
        </h2>
        <p className="muted">
          Create a private link for each owner. Links work once and expire after 72 hours. Email invite
          opens your mail app.
        </p>
        {!isSupabaseConfigured() && (
          <p className="form-feedback">
            Local demo · Open test links in new tabs of this browser. Keep the admin tab open for the
            timer. Other devices cannot join this demo.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {a.franchises.map((f) => (
          <div key={f.id} className="invite-row">
            <div className="flex items-center gap-3">
              <FranchiseLogo franchise={f} size={38} />
              <b>{f.name}</b>
              {f.isClaimed ? (
                <span className="ml-auto text-link break-all">Joined · {f.ownerName}</span>
              ) : (
                <button
                  className="quiet ml-auto shrink-0"
                  aria-label={(codes[f.id] ? "Replace link for " : "Create link for ") + f.name}
                  disabled={!!busy}
                  onClick={async () => {
                    if (codes[f.id] && !confirm("Replace the current invitation for " + f.name + "?"))
                      return;
                    setBusy(f.id);
                    setError("");
                    try {
                      const r = await a.issueFranchiseInvite(f.id);
                      if (r.code) setCodes({ ...codes, [f.id]: r.code });
                      else setError(r.message);
                    } catch {
                      setError("Could not create a link. Please retry.");
                    } finally {
                      setBusy("");
                    }
                  }}
                >
                  {busy === f.id ? "Creating…" : codes[f.id] ? "Replace link" : "Create link"}
                </button>
              )}
            </div>
            {codes[f.id] && !f.isClaimed && (
              <div className="mt-4">
                <Share
                  key={codes[f.id]}
                  link={location.origin + "/join?team=" + f.id + "#invite=" + codes[f.id]}
                  code={codes[f.id]}
                  team={f.name}
                />
              </div>
            )}
          </div>
        ))}
      </section>
      <section className="panel space-y-4">
        <h2>Viewers · Read only</h2>
        <Share link={viewer} code={a.settings.roomCode} />
      </section>
    </div>
  );
}

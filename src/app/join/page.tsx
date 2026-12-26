"use client";

import { Ticket, ArrowRight } from "lucide-react";
import React, { useState } from "react";
import "../admin/admin.css";
import Link from "next/link";
import { multiRoomEnabled, scoped } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { useAuction } from "@/context/AuctionContext";
import {
  HammerdownAuthPage,
  type HammerdownAuthMode,
} from "@/components/HammerdownAuthPage";
import { HammerdownFrame } from "@/components/HammerdownFrame";

function Invitation({ team, code }: { team: string; code: string }) {
  const app = useAuction(),
    router = useRouter();
  const [mode, change] = useState<HammerdownAuthMode>("signup"),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState("");
  const [error, fail] = useState(""),
    [success, info] = useState(""),
    [loading, wait] = useState(false);
  const setMode = (m: HammerdownAuthMode) => {
    change(m);
    fail("");
    info("");
    setPassword("");
    setConfirm("");
  };
  const go = () => {
    sessionStorage.removeItem("pendingInvite");
    router.replace("/auction#squad");
  };
  return (
    <HammerdownFrame
      home={false}
      onBack={mode === "login" ? () => router.push("/#home") : undefined}
      onSignIn={() => setMode("login")}
      onSignUp={() => setMode("signup")}
    >
      <HammerdownAuthPage
        onBack={()=>{sessionStorage.removeItem("pendingInvite");location.replace("/join")}}
        mode={mode}
        setMode={setMode}
        invitedTeam={app.franchises.find((f) => f.id === team)?.name}
        name={name}
        setName={setName}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        confirmPassword={confirm}
        setConfirmPassword={setConfirm}
        whatsapp=""
        setWhatsapp={() => {}}
        loading={loading}
        offline={false}
        error={error}
        success={success}
        onSubmit={async (e) => {
          e.preventDefault();
          if (loading) return;
          fail("");
          info("");
          if (mode === "signup" && confirm !== password)
            return fail("Passwords do not match.");
          wait(true);
          try {
            const result =
              mode === "forgot"
                ? await app.sendPasswordReset(email)
                : mode === "login"
                  ? await app.loginWithAccount(email, password, "team_owner")
                  : await app.registerTeamOwner(
                      email,
                      password,
                      name,
                      code,
                      team,
                    );
            if (
              mode === "login" &&
              !result.success &&
              result.message.startsWith("Account signed in")
            )
              setMode("signup");
            if (!result.success) fail(result.message);
            else if (mode === "forgot") info(result.message);
            else go();
          } catch {
            fail("Could not reach the account service. Check your connection and retry.");
          } finally {
            wait(false);
          }
        }}
      />
    </HammerdownFrame>
  );
}

export default function JoinAuctionPage() {
  const {
    authReady,
    franchises,
    role,
    authenticatedFranchiseId,
    logoutToSpectator,
    settings,
  } = useAuction();
  const [invite, setInvite] = useState<{ team: string; code: string } | null>(
    null,
  );
  const [error, setError] = useState("");
  React.useEffect(() => {
    const readInvite = () => {
      const raw = location.hash.slice(1) || sessionStorage.getItem("pendingInvite") || "";
      const params = new URLSearchParams(raw);
      const team = params.get("team") || "", code = params.get("invite") || "";
      if (team && code) sessionStorage.setItem("pendingInvite", raw);
      else sessionStorage.removeItem("pendingInvite");
      if (location.hash) history.replaceState(history.state, "", location.pathname+location.search);
      setInvite({ team, code });
    };
    readInvite();
    window.addEventListener("hashchange", readInvite);
    return () => window.removeEventListener("hashchange", readInvite);
  }, []);
  if (!invite || !authReady)
    return <main className="hd ad-empty">Opening invitation…</main>;
  if (
    !invite.code ||
    !franchises.some((t) => t.id === invite.team) ||
    settings.deleted
  )
    return (
      <HammerdownFrame home={false} onSignIn={() => location.assign("/")} onSignUp={() => location.assign("/#signup")}>
        <main className="hd-access hd-invite">
          <section className="hd-card">
            <div className="hd-pass"><span><Ticket size={20}/></span>FRANCHISE OWNER</div>
            <h1>Join a team<span>.</span></h1>
            <p className="hd-description">Paste the private link your auctioneer shared with you. Keep it between you and your team.</p>
            <form onSubmit={event => {
              event.preventDefault();
              const raw = String(new FormData(event.currentTarget).get("invitation")).trim();
              let url: URL;
              try { url = new URL(raw); }
              catch { return setError("Paste the complete team invitation link."); }
              const params = new URLSearchParams(url.hash.slice(1));
              const team = params.get("team"), code = params.get("invite");
              if(multiRoomEnabled && team && code && url.origin===location.origin && url.pathname==="/join" && (url.searchParams.has("auction") || scoped)){
                location.assign(url.href);return;
              }
              if (!["http:", "https:"].includes(url.protocol) || !/^\/join\/?$/.test(url.pathname) || !team || !code || !franchises.some(f => f.id === team))
                return setError("This invitation doesn't match an active team. Ask your auctioneer for a new link.");
              sessionStorage.setItem("pendingInvite", params.toString());
              setError("");
              setInvite({ team, code });
            }}>
              <div className="hd-field">
                <label htmlFor="invite-link">Team invitation link</label>
                <div><input required id="invite-link" name="invitation" autoComplete="off" type="password" placeholder="Paste your invitation here" /></div>
              </div>
              {(error || invite.code || (!scoped && settings.deleted)) && <p role="alert" className="hd-message">{settings.deleted && !scoped ? "No active auction." : error || "This team is no longer available."}</p>}
              <button className="hd-cta" disabled={!scoped && settings.deleted}>Continue <ArrowRight size={18} /></button>
            </form>
            <div className="hd-links"><Link href="/">← Back to sign in</Link></div>
          </section>
        </main>
      </HammerdownFrame>
    );
  if (role !== "spectator")
    return (
      <main className="hd ad-empty">
        <div>
          <Link className="ad-back" href={role==="admin"?"/admin":"/auction#squad"}>← Back to dashboard</Link>
          {authenticatedFranchiseId === invite.team ? (
            <Link
              href="/auction#squad"
              onClick={() => sessionStorage.removeItem("pendingInvite")}
            >
              Open my squad →
            </Link>
          ) : (
            <>
              <p>Another account is signed in.</p>
              <button onClick={logoutToSpectator}>
                Sign out and use invitation
              </button>
            </>
          )}
        </div>
      </main>
    );
  return <Invitation key={invite.team} team={invite.team} code={invite.code} />;
}

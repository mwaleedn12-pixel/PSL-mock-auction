"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Gavel, Eye, Shield, ArrowLeft } from "lucide-react";
import { useAuction } from "@/context/AuctionContext";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { hasDemoHost } from "@/lib/demo";
import { FranchiseLogo } from "./FranchiseLogo";
import Link from "next/link";

export function Access({ admin = false, viewer = false }: { admin?: boolean; viewer?: boolean }) {
  const a = useAuction(),
    router = useRouter(),
    cloud = isSupabaseConfigured();
  const [signup, setSignup] = useState(false),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  const [code, setCode] = useState(""),
    [team, setTeam] = useState(""),
    [name, setName] = useState("");
  const [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  const [invited, setInvited] = useState(false);
  const owner = !admin && !viewer;
  const franchise = a.franchises.find((f) => f.id === team);
  useEffect(() => {
    if (admin) {
      setSignup((!cloud && !hasDemoHost()) || new URLSearchParams(location.search).has("signup"));
      return;
    }
    if (viewer) return;
    const invite = new URLSearchParams(location.hash.slice(1)).get("invite");
    const id = new URLSearchParams(location.search).get("team");
    if (invite && id) {
      setInvited(true);
      setCode(invite);
      setTeam(id);
    }
  }, [admin, viewer, cloud]);
  const Icon = viewer ? Eye : admin ? Gavel : Shield;
  const active = a.role !== "spectator" && !viewer;
  async function submit() {
    if (viewer) {
      if (code.trim().toUpperCase() !== a.settings.roomCode.toUpperCase())
        return setMsg("Incorrect viewer code. Check the code with the admin.");
      location.replace("/auction?role=spectator&room=" + encodeURIComponent(a.settings.roomCode));
    } else if (owner) {
      const result = await a.joinTeam(name, code, team);
      if (result.success) {
        history.replaceState(history.state, "", "/join");
        router.replace("/auction");
      } else setMsg(result.message);
    } else if (!cloud) {
      setMsg(await a.demoHost(email, password, signup));
    } else if (!signup) {
      const r = await a.loginWithAccount(email, password, "admin");
      if (!r.success) setMsg(r.message);
    } else {
      const result = await getSupabase()!.auth.signUp({ email: email.trim(), password });
      if (result.error) return setMsg(result.error.message);
      setSignup(false);
      setPassword("");
      setMsg("Confirm your email and request admin approval before signing in.");
    }
  }
  return (
    <section className="desk max-w-md mx-auto my-6 sm:my-12">
      <Link className="inline-flex items-center gap-2 mb-5 muted" href="/">
        <ArrowLeft size={16} />
        Back home
      </Link>
      <form
        className="panel space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setMsg("");
          setBusy(true);
          try {
            await submit();
          } catch {
            setMsg("Could not continue. Check your connection and browser storage, then retry.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="access-icon">
          <Icon size={22} />
        </div>
        {active ? (
          <>
            <h1>Session active</h1>
            <p>You’re already in the room as {a.activeFranchise?.name || "admin"}.</p>
            <Link className="action" href={a.role === "admin" ? "/admin" : "/auction"}>
              Resume session
            </Link>
          </>
        ) : (
          <>
            <div>
              <h1>
                {viewer
                  ? "Join as viewer"
                  : admin
                    ? signup
                      ? "Create admin account"
                      : "Admin login"
                    : "Join as owner"}
              </h1>
              <p className="muted mt-2">
                {viewer
                  ? "Enter the viewer code to watch bids and explore squads."
                  : owner
                    ? "Use your franchise invitation. No login required."
                    : cloud
                      ? "Only approved admins can manage the auction."
                      : "Local demo in this browser. Use a test email and a demo password."}
              </p>
            </div>
            {admin && (
              <>
                <label className="block">
                  Admin email
                  <input
                    className="field"
                    type="email"
                    value={email}
                    required
                    autoComplete="email"
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label className="block">
                  Password
                  <input
                    className="field"
                    type="password"
                    required
                    minLength={signup ? 10 : 1}
                    autoComplete={signup ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                {signup && (
                  <p className="muted">
                    Use at least 10 characters.{cloud ? " New admins need project owner approval." : ""}
                  </p>
                )}
              </>
            )}
            {owner && (
              <>
                {invited && franchise ? (
                  <div className="flex items-center gap-3">
                    <FranchiseLogo franchise={franchise} />
                    <b>{franchise.name}</b>
                  </div>
                ) : (
                  <label className="block">
                    Franchise
                    <select
                      className="field"
                      required
                      value={team}
                      onChange={(e) => setTeam(e.target.value)}
                    >
                      <option value="">Select your team</option>
                      {a.franchises.map((f) => (
                        <option key={f.id} value={f.id} disabled={f.isClaimed}>
                          {f.name}
                          {f.isClaimed ? " · Joined" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {invited && (!franchise || franchise.isClaimed) ? (
                  <p role="alert">This link is invalid or the team has already joined.</p>
                ) : (
                  <label className="block">
                    Your name
                    <input
                      className="field"
                      required
                      minLength={2}
                      maxLength={60}
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                )}
              </>
            )}
            {!admin && !invited && (
              <label className="block">
                {viewer ? "Viewer code" : "Private code"}
                <input
                  className="field uppercase"
                  required
                  autoComplete="off"
                  autoCapitalize="characters"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
            )}
            {msg && (
              <p role="status" className="form-feedback">
                {msg}
              </p>
            )}
            <button
              className="action w-full"
              disabled={busy || (owner && (!franchise || franchise.isClaimed))}
            >
              {busy
                ? "Please wait…"
                : admin
                  ? signup
                    ? "Create account"
                    : "Sign in"
                  : viewer
                    ? "Watch auction"
                    : "Join franchise"}{" "}
              <ArrowRight size={16} />
            </button>
            {admin && (
              <div className="flex justify-between flex-wrap gap-3">
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setSignup(!signup);
                    setMsg("");
                    setPassword("");
                  }}
                >
                  {signup ? "Already registered? Sign in" : "Create admin account"}
                </button>
                {cloud && !signup && (
                  <button
                    type="button"
                    className="text-link"
                    onClick={async () =>
                      setMsg(
                        email ? (await a.sendPasswordReset(email)).message : "Enter your email first.",
                      )
                    }
                  >
                    Reset password
                  </button>
                )}
              </div>
            )}
            {owner && invited && (
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setInvited(false);
                  setCode("");
                  setMsg("");
                  history.replaceState(history.state, "", "/join");
                }}
              >
                Use a different code
              </button>
            )}
          </>
        )}
      </form>
    </section>
  );
}

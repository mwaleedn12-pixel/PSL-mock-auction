"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuction } from "@/context/AuctionContext";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { FranchiseLogo } from "./FranchiseLogo";

export function Access({ admin = false }: { admin?: boolean }) {
  const {
    role,
    accountEmail,
    franchises,
    loginWithAccount,
    registerTeamOwner,
    sendPasswordReset,
    logoutToSpectator,
    demoHost,
    claimFranchise,
  } = useAuction();
  const router = useRouter();
  const cloud = isSupabaseConfigured();
  const [signup, setSignup] = useState(!admin),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  const [team, setTeam] = useState(""),
    [code, setCode] = useState(""),
    [name, setName] = useState("");
  const [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (admin) return;
    const query = new URLSearchParams(location.search);
    const invite = new URLSearchParams(location.hash.slice(1)).get("invite");
    if (invite && query.get("team")) {
      setCode(invite);
      setTeam(query.get("team")!);
      history.replaceState(null, "", location.pathname);
    }
  }, [admin]);
  useEffect(() => {
    if (!admin && accountEmail) setSignup(true);
  }, [accountEmail, admin]);
  if (role !== "spectator")
    return (
      <div className="desk panel text-center space-y-4">
        <h2>You already have an active session</h2>
        <a className="action" href="/auction">
          Open auction
        </a>{" "}
        <button className="quiet" onClick={logoutToSpectator}>
          Sign out
        </button>
      </div>
    );
  const claim = !admin && signup;
  return (
    <div className="desk max-w-lg mx-auto my-8">
      <form
        className="panel space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMsg("");
          try {
            if (!cloud && admin) {
              demoHost();
              return;
            }
            if (admin && signup) {
              const { error } = await getSupabase()!.auth.signUp({ email: email.trim(), password });
              setMsg(
                error?.message ||
                  "Confirm your email and ask the project owner to approve your account. Then sign in.",
              );
              if (!error) {
                setSignup(false);
                setPassword("");
              }
              return;
            }
            const result = !cloud
              ? claimFranchise(team, name)
              : claim
                ? await registerTeamOwner(accountEmail || email, password, name, code, team)
                : await loginWithAccount(email, password, admin ? "admin" : "team_owner");
            if (result.success && !admin) router.push("/auction");
            else setMsg(result.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="eyebrow text-emerald-700">
          {cloud ? "Account access" : "Local demo · This browser only"}
        </div>
        <h1>{admin ? "Admin desk" : "Franchise owner"}</h1>
        {cloud ? (
          <div className="tabbar">
            {[false, true].map((b) => (
              <button
                type="button"
                className="flex-1"
                aria-pressed={signup === b}
                key={String(b)}
                onClick={() => {
                  setMsg("");
                  setSignup(b);
                }}
              >
                {b ? (admin ? "Sign up" : "Use invitation") : "Sign in"}
              </button>
            ))}
          </div>
        ) : (
          <p className="muted">
            Connect Supabase for secure accounts, private invitations and multi-device bidding. Keep the
            demo admin tab open during bidding.
          </p>
        )}
        {admin && signup && <p>New admins need approval from the project owner.</p>}
        {claim && (
          <>
            <div className="grid grid-cols-4 gap-2">
              {franchises.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  title={f.name}
                  disabled={cloud && f.isClaimed}
                  aria-pressed={team === f.id}
                  className={
                    "rounded-xl p-2 flex flex-col items-center gap-1 " +
                    (team === f.id ? "bg-emerald-100 ring-2 ring-emerald-700" : "bg-slate-50")
                  }
                  onClick={() => setTeam(f.id)}
                >
                  <FranchiseLogo size={36} franchise={f} />
                  <b>{f.shortName}</b>
                </button>
              ))}
            </div>
            <p>{franchises.find((f) => f.id === team)?.name || "Choose your franchise"}</p>
            <label className="block">
              Owner name
              <input
                className="field"
                required
                minLength={2}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {cloud && (
              <label className="block">
                Private code
                <input
                  className="field"
                  required
                  autoComplete="off"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
            )}
          </>
        )}
        {cloud &&
          (claim && accountEmail ? (
            <p>
              Signed in as {accountEmail}{" "}
              <button type="button" className="underline" onClick={logoutToSpectator}>
                Sign out
              </button>
            </p>
          ) : (
            <>
              <label className="block">
                Email
                <input
                  className="field"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className="block">
                Password
                <input
                  type="password"
                  className="field"
                  required
                  minLength={signup ? 10 : 1}
                  autoComplete={signup ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            </>
          ))}
        {msg && (
          <p role="status" className="rounded-lg bg-amber-50 text-amber-900 p-3">
            {msg}
          </p>
        )}
        <button className="action w-full" disabled={busy || (claim && !team)}>
          {busy
            ? "Please wait…"
            : !cloud && admin
              ? "Open demo admin"
              : claim
                ? "Join franchise"
                : signup
                  ? "Create account"
                  : "Sign in"}
        </button>
        {cloud && !signup && (
          <button type="button" onClick={async () => setMsg((await sendPasswordReset(email)).message)}>
            Reset password
          </button>
        )}
      </form>
    </div>
  );
}

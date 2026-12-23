"use client";

import React, { useState } from "react";
import "../admin/admin.css";
import Link from "next/link";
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
        mode={mode}
        setMode={setMode}
        invitedTeam={
          mode === "signup"
            ? app.franchises.find((f) => f.id === team)?.name
            : undefined
        }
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
  React.useEffect(() => {
    const raw =
      location.hash.slice(1) || sessionStorage.getItem("pendingInvite") || "";
    const params = new URLSearchParams(raw);
    const team = params.get("team") || "",
      code = params.get("invite") || "";
    if (team && code) {
      sessionStorage.setItem("pendingInvite", raw);
      history.replaceState(null, "", location.pathname);
    } else sessionStorage.removeItem("pendingInvite");
    setInvite({ team, code });
  }, []);
  if (!invite || !authReady)
    return <main className="hd ad-empty">Opening invitation…</main>;
  if (
    !invite.code ||
    !franchises.some((t) => t.id === invite.team) ||
    settings.deleted
  )
    return (
      <main className="hd ad-empty">
        <div>
          <h2>Team invitation required</h2>
          <p>Use the link from your auctioneer to join a team.</p>
          <Link href="/#login">Already an owner? Sign in →</Link>
        </div>
      </main>
    );
  if (role !== "spectator")
    return (
      <main className="hd ad-empty">
        <div>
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
  return <Invitation team={invite.team} code={invite.code} />;
}

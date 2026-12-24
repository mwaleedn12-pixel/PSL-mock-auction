"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuction } from "@/context/AuctionContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  HammerdownAuthPage,
  type HammerdownAuthMode,
} from "@/components/HammerdownAuthPage";
import { HammerdownFrame } from "@/components/HammerdownFrame";
import { HammerdownLandingPage } from "@/components/HammerdownLandingPage";
import { INITIAL_FRANCHISES } from "@/data/initialFranchises";
export default function LandingPage() {
  const router = useRouter();
  const [home, showHome] = useState(false);
  const {
    role,
    authReady,
    adminUser,
    loginWithAccount,
    signupAdmin,
    sendPasswordReset,
  } = useAuction();

  const [adminAuthMode, setAdminAuthMode] =
    useState<HammerdownAuthMode>("login");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminConfirmPassword, setAdminConfirmPassword] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminWhatsApp, setAdminWhatsApp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // If already authenticated, redirect appropriately
  useEffect(() => {
    if (!authReady) return;
    if (adminUser) {
      router.replace("/admin");
    } else if (role === "team_owner") {
      router.replace("/auction#squad");
    }
  }, [authReady, adminUser, role, router]);

  const openScreen = (screen: HammerdownAuthMode) => {
    showHome(false);
    setAdminPassword("");
    setAdminConfirmPassword("");
    setError(null);
    setSuccess(null);
    setAdminAuthMode(screen);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  useEffect(() => {
    const navigate = () => {
      const screen = window.location.hash.slice(1);
      if (screen === "home" || screen === "contact") {
        showHome(true);
        return;
      }
      openScreen(screen === "signup" || screen === "forgot" ? screen : "login");
      if (new URLSearchParams(screen).has("error_description")) {
        setError("This email link is invalid or has expired. Please request a new link.");
        history.replaceState(history.state, "", "/");
      }
    };
    navigate();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  const navigateTo = (screen: HammerdownAuthMode) => {
    const url = screen === "login" ? "/" : "#" + screen;
    window.history.pushState(null, "", url);
    openScreen(screen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setSuccess(null);
    if (adminAuthMode === "signup" && adminPassword !== adminConfirmPassword) {
      setError("Your passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const result = adminAuthMode === "signup"
        ? await signupAdmin(adminEmail, adminPassword, adminName, adminWhatsApp)
        : adminAuthMode === "forgot"
          ? await sendPasswordReset(adminEmail)
          : await loginWithAccount(adminEmail, adminPassword, "admin");
      if (!result.success) {
        setError(result.message);
        return;
      }
      setAdminPassword("");
      setAdminConfirmPassword("");
      if (adminAuthMode === "signup") {
        setAdminWhatsApp("");
        window.history.replaceState(history.state, "", "/");
        setAdminAuthMode("login");
      }
      setSuccess(result.message);
    } catch {
      setError("Unable to reach the sign-in service. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  if (adminUser || role === "team_owner")
    return (
      <main className="hd hd-auth grid place-items-center">
        Restoring your session…
      </main>
    );

  const about = () => {
    history.pushState(null, "", "/#home");
    showHome(true);
    window.scrollTo(0, 0);
  };
  if (home)
    return (
      <HammerdownFrame
        home
        onSignIn={() => navigateTo("login")}
        onSignUp={() => navigateTo("signup")}
      >
        <HammerdownLandingPage
          franchises={INITIAL_FRANCHISES}
          onSignUp={() => navigateTo("signup")}
          onJoinTeam={() => router.push("/join")}
          onWatchLive={() => location.assign("/auction?role=spectator")}
        />
      </HammerdownFrame>
    );
  return (
    <HammerdownFrame
      home={false}
      onBack={adminAuthMode === "login" ? about : undefined}
      onSignIn={() => navigateTo("login")}
      onSignUp={() => navigateTo("signup")}
    >
      <HammerdownAuthPage
        onBack={about}
        mode={adminAuthMode}
        setMode={navigateTo}
        email={adminEmail}
        setEmail={setAdminEmail}
        name={adminName}
        setName={setAdminName}
        whatsapp={adminWhatsApp}
        setWhatsapp={setAdminWhatsApp}
        password={adminPassword}
        setPassword={setAdminPassword}
        confirmPassword={adminConfirmPassword}
        setConfirmPassword={setAdminConfirmPassword}
        error={error}
        success={success}
        loading={loading}
        offline={!isSupabaseConfigured()}
        onSubmit={handleSubmit}
      />
    </HammerdownFrame>
  );
}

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
  const [home, showHome] = useState(true);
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
      if (screen === "login" || screen === "signup" || screen === "forgot")
        openScreen(screen);
      else showHome(true);
    };
    navigate();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  const navigateTo = (screen: HammerdownAuthMode) => {
    const url = "#" + screen;
    window.history.pushState(null, "", url);
    openScreen(screen);
  };

  // --- AUCTIONEER LOGIN ---
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    const res = await loginWithAccount(adminEmail, adminPassword, "admin");
    setLoading(false);
    if (res.success) {
      setSuccess("Welcome to the auctioneer control room. Redirecting...");
    } else {
      setError(res.message || "Invalid credentials.");
    }
  };

  const handleAuctioneerSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (adminPassword !== adminConfirmPassword) {
      setError("Your passwords do not match.");
      return;
    }
    setLoading(true);
    const res = await signupAdmin(
      adminEmail,
      adminPassword,
      adminName,
      adminWhatsApp,
    );
    setLoading(false);
    if (res.success) {
      setSuccess(res.message);
      setAdminPassword("");
      setAdminConfirmPassword("");
      setAdminWhatsApp("");
      window.history.replaceState(null, "", "#login");
      setAdminAuthMode("login");
    } else {
      setError(res.message);
    }
  };

  const handlePasswordResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    const res = await sendPasswordReset(adminEmail);
    setLoading(false);
    if (res.success) setSuccess(res.message);
    else setError(res.message);
  };

  if (!authReady || adminUser || role === "team_owner")
    return (
      <main className="hd hd-auth grid place-items-center">
        Restoring your session…
      </main>
    );

  const back = () => {
    history.pushState(null, "", "/");
    showHome(true);
    window.scrollTo(0, 0);
  };
  if (home)
    return (
      <HammerdownFrame
        home
        onBack={back}
        onSignIn={() => navigateTo("login")}
        onSignUp={() => navigateTo("signup")}
      >
        <HammerdownLandingPage
          franchises={INITIAL_FRANCHISES}
          onSignUp={() => navigateTo("signup")}
          onJoinTeam={() => router.push("/join")}
          onWatchLive={() => router.push("/auction?role=spectator")}
        />
      </HammerdownFrame>
    );
  return (
    <HammerdownFrame
      home={false}
      onBack={back}
      onSignIn={() => navigateTo("login")}
      onSignUp={() => navigateTo("signup")}
    >
      <HammerdownAuthPage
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
        onSubmit={
          adminAuthMode === "signup"
            ? handleAuctioneerSignup
            : adminAuthMode === "forgot"
              ? handlePasswordResetRequest
              : handleAdminLogin
        }
      />
    </HammerdownFrame>
  );
}

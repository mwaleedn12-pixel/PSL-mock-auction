"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuction } from "@/context/AuctionContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { FranchiseLogo } from "@/components/FranchiseLogo";
import { HammerdownLandingPage } from "@/components/HammerdownLandingPage";
import { HammerdownAuthPage, type HammerdownAuthMode } from "@/components/HammerdownAuthPage";
import { HammerdownFrame } from "@/components/HammerdownFrame";
import {
  CheckCircle,
  AlertCircle,
  X,
  Shield,
} from "lucide-react";

type EntryMode = "home" | "owner" | "admin";

export default function LandingPage() {
  const router = useRouter();
  const {
    role,
    franchises,
    loginAsAdmin,
    loginWithAccount,
    signupAdmin,
    sendPasswordReset,
    claimFranchise,
    switchRoleDirectly,
    activeFranchise,
  } = useAuction();

  const [mode, setMode] = useState<EntryMode>("home");
  const [adminAuthMode, setAdminAuthMode] = useState<HammerdownAuthMode>("login");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminConfirmPassword, setAdminConfirmPassword] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminWhatsApp, setAdminWhatsApp] = useState("");
  const [ownerCode, setOwnerCode] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerStep, setOwnerStep] = useState<"code" | "name" | "done">("code");
  const [selectedFranchise, setSelectedFranchise] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // If already authenticated, redirect appropriately
  useEffect(() => {
    if (role === "admin") {
      router.push("/auction");
    } else if (role === "team_owner" && activeFranchise) {
      router.push("/auction");
    }
  }, [role, activeFranchise, router]);

  const openScreen = (screen: HammerdownAuthMode | "home") => {
    setAdminPassword("");
    setAdminConfirmPassword("");
    setError(null);
    setSuccess(null);
    setMode(screen === "home" ? "home" : "admin");
    if (screen !== "home") setAdminAuthMode(screen);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  useEffect(() => {
    const navigate = () => {
      const screen = window.location.hash.slice(1);
      if (screen === "login" || screen === "signup" || screen === "forgot") openScreen(screen);
      else if (!screen) openScreen("home");
    };
    navigate();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  const navigateTo = (screen: HammerdownAuthMode | "home") => {
    const url = screen === "home" ? window.location.pathname + window.location.search : "#" + screen;
    window.history.pushState(null, "", url);
    openScreen(screen);
  };

  // --- AUCTIONEER LOGIN ---
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    const res = isSupabaseConfigured()
      ? await loginWithAccount(adminEmail, adminPassword, "admin")
      : loginAsAdmin(adminPassword);
    setLoading(false);
    if (res.success) {
      setSuccess("Welcome to the auctioneer control room. Redirecting...");
      setTimeout(() => router.push("/auction"), 1000);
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
    const res = await signupAdmin(adminEmail, adminPassword, adminName, adminWhatsApp);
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

  // --- OWNER: Validate team code ---
  const handleOwnerCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = ownerCode.trim().toUpperCase();
    // Find franchise by code (shortName or id match)
    const matched = franchises.find(
      (f) =>
        f.id.toUpperCase() === code ||
        f.shortName.toUpperCase() === code ||
        (f as any).joinCode?.toUpperCase() === code
    );
    if (!matched) {
      setError("Invalid team code. Please ask your admin for the correct code.");
      return;
    }
    if (matched.isClaimed && matched.ownerName) {
      setError(`${matched.name} is already claimed by ${matched.ownerName}. Contact admin.`);
      return;
    }
    setSelectedFranchise(matched.id);
    setOwnerStep("name");
  };

  // --- OWNER: Submit name and claim ---
  const handleOwnerNameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedFranchise) return;
    if (!ownerName.trim()) {
      setError("Please enter your name.");
      return;
    }
    setLoading(true);
    const res = claimFranchise(selectedFranchise, ownerName.trim());
    setLoading(false);
    if (res.success) {
      setOwnerStep("done");
      setSuccess(res.message);
      setTimeout(() => router.push("/auction"), 1200);
    } else {
      setError(res.message);
    }
  };

  // --- SPECTATOR ---
  const handleSpectate = () => {
    switchRoleDirectly("spectator");
    router.push("/auction");
  };

  const selectedF = franchises.find((f) => f.id === selectedFranchise);
  if (mode !== "owner") {
    return (
      <HammerdownFrame home={mode === "home"} onBack={() => navigateTo("home")}
        onSignIn={() => navigateTo("login")} onSignUp={() => navigateTo("signup")}>
        {mode === "home" ? (
          <HammerdownLandingPage
            franchises={franchises}
            onSignUp={() => navigateTo("signup")}
            onJoinTeam={() => isSupabaseConfigured() ? router.push("/join") : setMode("owner")}
            onWatchLive={handleSpectate}
          />
        ) : (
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
            onSubmit={adminAuthMode === "signup" ? handleAuctioneerSignup : adminAuthMode === "forgot" ? handlePasswordResetRequest : handleAdminLogin}
          />
        )}
      </HammerdownFrame>
    );
  }

  // ============================================================
  // RENDER: OWNER JOIN (Step 1 — Code, Step 2 — Name)
  // ============================================================
  if (mode === "owner") {
    return (
      <div className="hammerdown-auth min-h-[100svh] flex items-center justify-center bg-[#080b14] px-4 py-10 text-[#eef2ff]">
        <div className="w-full max-w-md">
          <button
            onClick={() => {
              setMode("home");
              setError(null);
              setOwnerStep("code");
              setSelectedFranchise(null);
              setOwnerCode("");
              setOwnerName("");
            }}
            className="flex items-center gap-2 text-slate-400 hover:text-white text-xs font-bold mb-6 transition-colors"
          >
            ← Back
          </button>

          <div className="rounded-3xl border border-[#2a3852] bg-gradient-to-b from-[#172134] to-[#111827] p-6 shadow-2xl shadow-black/40 sm:p-8">
            {/* Step indicator */}
            <div className="flex items-center gap-2 mb-6">
              <div
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase border ${
                  ownerStep === "code"
                    ? "bg-[#adc8ff]/10 border-[#adc8ff]/40 text-[#c5d5ff]"
                    : "bg-slate-800 border-slate-700 text-slate-500"
                }`}
              >
                <span>1</span> Team Code
              </div>
              <div className="w-6 h-px bg-slate-700" />
              <div
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase border ${
                  ownerStep === "name"
                    ? "bg-[#adc8ff]/10 border-[#adc8ff]/40 text-[#c5d5ff]"
                    : ownerStep === "done"
                    ? "bg-[#adc8ff]/10 border-[#adc8ff]/40 text-[#c5d5ff]"
                    : "bg-slate-800 border-slate-700 text-slate-500"
                }`}
              >
                <span>2</span> Your Name
              </div>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
                <button onClick={() => setError(null)} className="ml-auto">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {success && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" />
                {success}
              </div>
            )}

            {/* STEP 1: Team Code */}
            {ownerStep === "code" && (
              <>
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                    <Shield className="w-6 h-6 text-emerald-400" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-white">Join as Owner</h2>
                    <p className="text-slate-400 text-xs">Enter your team code to continue</p>
                  </div>
                </div>

                <form onSubmit={handleOwnerCodeSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1.5">
                      Team Code
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. IU, KK, LQ, PZ, QG, RPZ, MS, HHK"
                      value={ownerCode}
                      onChange={(e) => setOwnerCode(e.target.value.toUpperCase())}
                      className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 text-white text-sm font-black uppercase outline-none placeholder-slate-600 tracking-wider transition-colors"
                      autoFocus
                      maxLength={10}
                      required
                    />
                    <p className="text-slate-600 text-[11px] mt-1">
                      Ask your auction admin for the team code
                    </p>
                  </div>

                  {/* Quick team grid */}
                  <div>
                    <p className="text-slate-500 text-[10px] font-bold uppercase mb-2">
                      Available Teams
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {franchises.map((f) => (
                        <button
                          type="button"
                          key={f.id}
                          onClick={() => setOwnerCode(f.shortName)}
                          disabled={f.isClaimed && !!f.ownerName}
                          className={`rounded-xl p-2 text-center border text-[10px] font-black transition-all ${
                            f.isClaimed && f.ownerName
                              ? "border-slate-800 bg-slate-900/30 text-slate-600 cursor-not-allowed"
                              : ownerCode === f.shortName
                              ? "border-[#adc8ff] bg-[#adc8ff]/10 text-[#c5d5ff]"
                              : "border-[#2a3852] bg-[#0b1120] text-slate-300 hover:border-[#adc8ff]/60 hover:text-white"
                          }`}
                        >
                          <FranchiseLogo franchise={f} size={30} className="mx-auto mb-1 rounded-lg" />
                          <span className="block truncate">{f.shortName}</span>
                          {f.isClaimed && f.ownerName && (
                            <span className="text-[8px] text-slate-500">Taken</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black text-sm uppercase tracking-wider transition-all shadow-lg shadow-emerald-500/20"
                  >
                    Verify Team Code →
                  </button>
                </form>
              </>
            )}

            {/* STEP 2: Owner Name */}
            {ownerStep === "name" && selectedF && (
              <>
                <div className="flex items-center gap-3 mb-6">
                  <FranchiseLogo franchise={selectedF} size={48} className="rounded-2xl" />
                  <div>
                    <h2 className="text-xl font-black text-white">{selectedF.name}</h2>
                    <p className="text-slate-400 text-xs">Enter your name to claim ownership</p>
                  </div>
                </div>

                <form onSubmit={handleOwnerNameSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1.5">
                      Your Full Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Ali Khan, Sara Malik"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 text-white text-sm font-semibold outline-none placeholder-slate-600 transition-colors"
                      autoFocus
                      required
                    />
                    <p className="text-slate-600 text-[11px] mt-1">
                      This will be shown during live bidding broadcasts
                    </p>
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => { setOwnerStep("code"); setError(null); }}
                      className="flex-1 py-3 rounded-xl border border-slate-700 text-slate-400 font-bold text-xs hover:bg-slate-800 transition-colors"
                    >
                      ← Change Team
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-2 flex-grow py-3 px-6 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black text-sm uppercase tracking-wider transition-all disabled:opacity-50 shadow-lg shadow-emerald-500/20"
                    >
                      {loading ? "Joining..." : "Claim & Enter Auction →"}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}

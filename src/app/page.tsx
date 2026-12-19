"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuction } from "@/context/AuctionContext";
import { formatPKR } from "@/lib/rules";
import { isSupabaseConfigured } from "@/lib/supabase";
import { FranchiseLogo } from "@/components/FranchiseLogo";
import {
  Gavel,
  Eye,
  Crown,
  ArrowRight,
  Lock,
  User,
  CheckCircle,
  AlertCircle,
  X,
  Clock,
  Users,
  Zap,
  Shield,
} from "lucide-react";

type EntryMode = "home" | "admin";

export default function LandingPage() {
  const router = useRouter();
  const {
    role,
    franchises,
    auctionStatus,
    currentPlayer,
    highestBid,
    timer,
    loginWithAccount,
    sendPasswordReset,
    activeFranchise,
  } = useAuction();

  const [mode, setMode] = useState<EntryMode>("home");
  const [adminAuthMode, setAdminAuthMode] = useState<"login" | "forgot">("login");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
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

  const isLive = auctionStatus === "Live";
  const totalClaimed = franchises.filter((f) => f.isClaimed).length;

  // --- AUCTIONEER LOGIN ---
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await loginWithAccount(adminEmail, adminPassword, "admin");
    setLoading(false);
    if (res.success) {
      setSuccess("Welcome to the auctioneer control room. Redirecting...");
      setAdminPassword("");
    } else {
      setError(res.message || "Invalid credentials.");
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


  // --- SPECTATOR ---
  const handleSpectate = () => {
    router.push("/auction");
  };

  const glowPositions = [
    [8, 18], [30, 7], [66, 10], [92, 24],
    [90, 78], [64, 92], [30, 88], [7, 68],
  ];
  const franchiseAtmosphere = franchises.flatMap((franchise, index) => {
    const [x, y] = glowPositions[index % glowPositions.length];
    const [secondaryX, secondaryY] = glowPositions[(index + 3) % glowPositions.length];
    return [
      `radial-gradient(ellipse 30rem 23rem at ${x}% ${y}%, color-mix(in srgb, ${franchise.primaryColor} 13%, transparent), transparent 72%)`,
      `radial-gradient(ellipse 24rem 18rem at ${secondaryX}% ${secondaryY}%, color-mix(in srgb, ${franchise.secondaryColor} 9%, transparent), transparent 74%)`,
    ];
  }).join(", ");
  const atmosphereStyle = {
    backgroundImage: `${franchiseAtmosphere}, linear-gradient(145deg, #f8fbff 0%, #f3f7fc 54%, #fffaf1 100%)`,
  };

  // ============================================================
  // RENDER: HOME
  // ============================================================
  if (mode === "home") {
    return (
      <div
        className="landing-backdrop min-h-[100svh] flex flex-col items-center justify-center relative overflow-hidden text-slate-900 selection:bg-emerald-200 selection:text-slate-950"
        style={atmosphereStyle}
      >
        <div className="absolute inset-0 pointer-events-none opacity-40" aria-hidden="true">
          <div className="landing-grid absolute inset-0" />
          <div className="absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-white/55 to-transparent" />
        </div>

        <div className="landing-content relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex flex-col items-center">
          {/* PSL Logo + Branding */}
          <div className="landing-hero flex items-center gap-4 mb-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/psl-brand.jpg"
              alt="HBL PSL"
              className="w-16 h-16 rounded-2xl object-cover border border-white/80 shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/5"
            />
            <div>
              <p className="text-emerald-800 text-[11px] sm:text-xs font-black uppercase tracking-[0.18em] mb-1">
                HBL Pakistan Super League
              </p>
              <h1 className="text-3xl sm:text-5xl font-black text-slate-950 tracking-tight leading-none">
                PSL 12{" "}
                <span className="bg-gradient-to-r from-emerald-700 via-sky-700 to-amber-600 bg-clip-text text-transparent">
                  Mock Auction
                </span>
              </h1>
            </div>
          </div>

          {/* Live Status Bar */}
          <div className="landing-status flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 mb-8 sm:mb-10 mt-3 px-4 py-2 rounded-full border border-white/80 bg-white/65 backdrop-blur-md shadow-sm shadow-slate-900/5">
            <span
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider border ${
                isLive
                  ? "bg-red-50 border-red-200 text-red-700"
                  : auctionStatus === "Paused"
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-white border-slate-200 text-slate-600"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isLive ? "bg-red-500 animate-ping" : "bg-slate-400"
                }`}
              />
              {isLive ? "LIVE NOW" : auctionStatus === "Paused" ? "PAUSED" : "READY"}
            </span>

            {currentPlayer && isLive && (
              <span className="text-slate-600 text-xs font-semibold">
                On Block:{" "}
                <span className="text-slate-950 font-black">{currentPlayer.name}</span>
                {" · "}
                <span className="text-amber-700 font-mono font-black">
                  {highestBid ? formatPKR(highestBid.amount) : formatPKR(currentPlayer.basePrice)}
                </span>
                {" · "}
                <span className="text-red-700 font-mono font-black">{timer}s</span>
              </span>
            )}

            <span className="text-slate-600 text-xs font-semibold">
              {totalClaimed}/{franchises.length} Teams Joined
            </span>
          </div>

          {/* Three Entry Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5 w-full max-w-5xl">
            {/* FRANCHISE OWNER */}
            <button
              onClick={() => router.push("/join")}
              className="landing-role-card group relative overflow-hidden rounded-3xl border border-emerald-200 bg-white/80 backdrop-blur-xl p-5 sm:p-6 text-left shadow-lg shadow-emerald-950/[0.04] hover:border-emerald-300 hover:shadow-2xl hover:shadow-emerald-700/10 transition-all duration-300 hover:-translate-y-1 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/20"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-emerald-100/75 via-white/20 to-transparent opacity-70 group-hover:opacity-100 transition-opacity" />
              <div className="relative z-10">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                  <Gavel className="w-7 h-7 text-emerald-700" />
                </div>
                <h3 className="text-lg font-black text-slate-900 mb-1">Franchise Owner</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Sign in or use your invitation to join a franchise.
                </p>
                <div className="mt-5 flex items-center gap-1 text-emerald-800 text-xs font-black group-hover:gap-2 transition-all">
                  Join as Owner <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </button>

            {/* SPECTATOR */}
            <button
              onClick={handleSpectate}
              className="landing-role-card group relative overflow-hidden rounded-3xl border border-blue-200 bg-white/80 backdrop-blur-xl p-5 sm:p-6 text-left shadow-lg shadow-blue-950/[0.04] hover:border-blue-300 hover:shadow-2xl hover:shadow-blue-700/10 transition-all duration-300 hover:-translate-y-1 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/20"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-blue-100/75 via-white/20 to-transparent opacity-70 group-hover:opacity-100 transition-opacity" />
              <div className="relative z-10">
                <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                  <Eye className="w-7 h-7 text-blue-700" />
                </div>
                <h3 className="text-lg font-black text-slate-900 mb-1">Spectator</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Watch the live auction in real-time. Read-only access — no bidding.
                </p>
                <div className="mt-5 flex items-center gap-1 text-blue-800 text-xs font-black group-hover:gap-2 transition-all">
                  Watch Live <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </button>

            {/* ADMIN */}
            <button
              onClick={() => setMode("admin")}
              className="landing-role-card group relative overflow-hidden rounded-3xl border border-amber-200 bg-white/80 backdrop-blur-xl p-5 sm:p-6 text-left shadow-lg shadow-amber-950/[0.04] hover:border-amber-300 hover:shadow-2xl hover:shadow-amber-700/10 transition-all duration-300 hover:-translate-y-1 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/20"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-amber-100/80 via-white/20 to-transparent opacity-70 group-hover:opacity-100 transition-opacity" />
              <div className="relative z-10">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                  <Crown className="w-7 h-7 text-amber-700" />
                </div>
                <h3 className="text-lg font-black text-slate-900 mb-1">Auctioneer</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Control the auction room, manage players, rules and franchises.
                </p>
                <div className="mt-5 flex items-center gap-1 text-amber-800 text-xs font-black group-hover:gap-2 transition-all">
                  Auctioneer Login <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </button>
          </div>

          <p className="mt-7 text-slate-500 text-[11px] text-center">
            HBL PSL 12 Live Mock Auction · Real-time Multi-Device Platform
          </p>
        </div>
      </div>
    );
  }

  // ============================================================
  // RENDER: ADMIN LOGIN
  // ============================================================
  if (mode === "admin") {
    return (
      <div className="landing-backdrop min-h-[100svh] flex items-center justify-center px-4 py-10 text-slate-900" style={atmosphereStyle}>
        <div className="w-full max-w-sm">
          <button
            onClick={() => { setMode("home"); setError(null); }}
            className="flex items-center gap-2 text-slate-600 hover:text-slate-950 text-xs font-bold mb-6 transition-colors"
          >
            ← Back
          </button>

          <div className="landing-panel rounded-3xl border border-amber-200 bg-white/90 backdrop-blur-xl p-6 sm:p-8 shadow-2xl shadow-amber-950/10">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center">
                <Crown className="w-6 h-6 text-amber-700" />
              </div>
              <div>
                <h2 className="text-xl font-black text-white">
                  {adminAuthMode === "forgot" ? "Reset Password" : "Auctioneer Login"}
                </h2>
                <p className="text-slate-400 text-xs">PSL Auction Control Room · Approved accounts only</p>
              </div>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}
            {success && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" />
                {success}
              </div>
            )}

            <form
              onSubmit={adminAuthMode === "forgot" ? handlePasswordResetRequest : handleAdminLogin}
              className="space-y-4"
            >
              {isSupabaseConfigured() && (
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1.5">Account email</label>
                  <input
                    type="email"
                    placeholder="auctioneer@example.com"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    autoComplete="email"
                    className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30 text-white text-sm font-semibold outline-none"
                    required
                  />
                </div>
              )}
              {adminAuthMode !== "forgot" && <div>
                <label className="block text-xs font-bold text-slate-400 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  placeholder="Enter your password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30 text-white text-sm font-semibold outline-none placeholder-slate-600 transition-colors"
                  autoFocus
                  required
                />
                {!isSupabaseConfigured() && <p className="text-slate-600 text-[11px] mt-1">Offline demo mode only. Configure Supabase for real accounts.</p>}
              </div>}

              <button
                type="submit"
                disabled={loading || !isSupabaseConfigured()}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-sm uppercase tracking-wider transition-all disabled:opacity-50 shadow-lg shadow-amber-500/20"
              >
                {loading ? "Please wait..." : adminAuthMode === "forgot" ? "Send Reset Link" : "Enter Auctioneer Room"}
              </button>
            </form>

            {isSupabaseConfigured() && (
              <div className="mt-5 text-center space-y-3">
                {adminAuthMode === "login" && <>
                  <button type="button" onClick={() => { setAdminAuthMode("forgot"); setError(null); setSuccess(null); }} className="text-xs text-amber-300 hover:text-amber-200 underline underline-offset-4">Forgot password?</button>
                </>}
                {adminAuthMode !== "login" && <button type="button" onClick={() => { setAdminAuthMode("login"); setError(null); setSuccess(null); }} className="text-xs text-slate-300 hover:text-white underline underline-offset-4">Back to auctioneer login</button>}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
  return null;
}

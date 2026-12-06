"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useAuction } from "@/context/AuctionContext";
import {
  Shield,
  Crown,
  Eye,
  LogOut,
  X,
  CheckCircle,
  AlertCircle,
} from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const {
    role,
    activeFranchise,
    logoutToSpectator,
  } = useAuction();

  const [tab, setTab] = useState<"team" | "admin" | "spectator">("team");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSpectatorClick = () => {
    logoutToSpectator();
    setSuccessMessage("Switched to Spectator Mode (Read-Only).");
    setTimeout(() => {
      setSuccessMessage(null);
      onClose();
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative animate-fadeIn">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-lg font-black text-white">Role-Based Access</h3>
            <p className="text-xs text-slate-400">Team owner, auctioneer, or spectator access</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Active Status Pill */}
        <div className="my-4 p-3 bg-slate-950/80 border border-slate-800 rounded-2xl flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {role === "admin" ? (
              <Crown className="w-5 h-5 text-amber-400" />
            ) : role === "team_owner" ? (
              <Shield className="w-5 h-5 text-emerald-400" />
            ) : (
              <Eye className="w-5 h-5 text-slate-400" />
            )}
            <div>
              <span className="text-[10px] text-slate-500 uppercase font-bold block">Current Role</span>
              <span className="text-xs font-black text-white capitalize">
                {role === "team_owner" && activeFranchise
                  ? `Team Owner (${activeFranchise.shortName})`
                  : role === "admin"
                  ? "Auctioneer"
                  : "Spectator (Public Read-Only)"}
              </span>
            </div>
          </div>

          {role !== "spectator" && (
            <button
              onClick={logoutToSpectator}
              className="px-2.5 py-1 text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg flex items-center gap-1 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          )}
        </div>

        {/* Tab Buttons */}
        <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-2xl border border-slate-800 text-xs font-bold mb-4">
          <button
            onClick={() => {
              setTab("team");
              setErrorMessage(null);
            }}
            className={`py-2 rounded-xl transition-all ${
              tab === "team"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Team Owner
          </button>
          <button
            onClick={() => {
              setTab("admin");
              setErrorMessage(null);
            }}
            className={`py-2 rounded-xl transition-all ${
              tab === "admin"
                ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Auctioneer
          </button>
          <button
            onClick={() => {
              setTab("spectator");
              setErrorMessage(null);
            }}
            className={`py-2 rounded-xl transition-all ${
              tab === "spectator"
                ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Spectator
          </button>
        </div>

        {/* Feedback Alerts */}
        {errorMessage && (
          <div className="mb-4 p-3 rounded-xl bg-red-950/60 border border-red-500/50 flex items-center gap-2 text-xs text-red-300 font-semibold animate-shake">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/50 flex items-center gap-2 text-xs text-emerald-300 font-semibold">
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Tab 1: Team Owner Login Form */}
        {tab === "team" && (
          <div className="space-y-3.5 text-xs">
            <p className="text-slate-300 leading-relaxed">Team passkeys have been retired. Owners now use an email account and a one-time invitation linked to their franchise.</p>
            <Link href="/join" onClick={onClose} className="block w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black uppercase tracking-wider text-center transition-colors shadow-lg shadow-emerald-500/20 mt-2">
              Open Team Join Page
            </Link>
          </div>
        )}

        {/* Tab 2: Admin Login Form */}
        {tab === "admin" && (
          <div className="space-y-3.5 text-xs">
            <p className="text-slate-300 leading-relaxed">Auctioneer access uses an account provisioned for this auction room.</p>
            <Link href="/admin" onClick={onClose} className="block w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase tracking-wider text-center transition-colors shadow-lg shadow-amber-500/20 mt-2">
              Open Auctioneer Sign In
            </Link>
          </div>
        )}

        {/* Tab 3: Spectator */}
        {tab === "spectator" && (
          <div className="space-y-4 text-xs py-2 text-center">
            <p className="text-slate-400">
              Spectator mode is free and public. You can watch the real-time live auction, monitor all team squads, view career statistics, and read final reports.
            </p>
            <p className="text-slate-500 text-[11px]">
              Spectators cannot place bids or modify team configurations.
            </p>

            <button
              onClick={handleSpectatorClick}
              className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black uppercase tracking-wider transition-colors"
            >
              Continue as Spectator (Read-Only)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};


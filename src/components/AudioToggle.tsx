"use client";

import React, { useState } from "react";
import { soundEngine } from "@/lib/audio";
import { useAuction } from "@/context/AuctionContext";
import { Volume2, VolumeX, Mic, MicOff } from "lucide-react";

export const AudioToggle: React.FC = () => {
  const { themeMode } = useAuction();
  const isDark = themeMode === "broadcast_dark";
  const [soundOn, setSoundOn] = useState<boolean>(soundEngine.isEnabled());
  const [voiceOn, setVoiceOn] = useState<boolean>(soundEngine.isVoiceEnabled());

  const toggleSound = () => {
    const next = !soundOn;
    soundEngine.setEnabled(next);
    setSoundOn(next);
    if (next) soundEngine.playBidSound();
  };

  const toggleVoice = () => {
    const next = !voiceOn;
    soundEngine.setVoiceEnabled(next);
    setVoiceOn(next);
    if (next) soundEngine.speakAnnouncement("Voice announcer active");
  };

  return (
    <div className={`flex items-center gap-1.5 rounded-full px-2 py-1 text-xs border ${isDark ? "bg-slate-900/80 border-slate-700/60" : "bg-white/90 border-slate-200 shadow-sm"}`}>
      <button
        onClick={toggleSound}
        title={soundOn ? "Mute Auction Sounds" : "Unmute Auction Sounds"}
        className={`p-1.5 rounded-full transition-colors ${
          soundOn
            ? isDark ? "text-emerald-400 hover:bg-emerald-500/20" : "text-emerald-700 hover:bg-emerald-50"
            : isDark ? "text-slate-500 hover:bg-slate-800" : "text-slate-500 hover:bg-slate-100"
        }`}
      >
        {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
      </button>

      <div className={`w-[1px] h-3.5 ${isDark ? "bg-slate-700" : "bg-slate-200"}`} />

      <button
        onClick={toggleVoice}
        title={voiceOn ? "Turn off Voice Announcer" : "Turn on Voice Announcer"}
        className={`p-1.5 rounded-full transition-colors ${
          voiceOn
            ? isDark ? "text-amber-400 hover:bg-amber-500/20" : "text-amber-700 hover:bg-amber-50"
            : isDark ? "text-slate-500 hover:bg-slate-800" : "text-slate-500 hover:bg-slate-100"
        }`}
      >
        {voiceOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
      </button>
    </div>
  );
};


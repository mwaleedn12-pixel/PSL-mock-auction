"use client";
import { useState } from "react";
import type { Player } from "@/types/auction";

export function Portrait({ player, size = 52 }: { player: Player; size?: number }) {
  const [failed, setFailed] = useState("");
  const url = player.profileSource && player.photoUrl;
  return (
    <span
      role="img" aria-label={player.name} className="rounded-2xl overflow-hidden inline-grid shrink-0 place-items-center bg-[#dcf3eb] font-black text-[#06564c]"
      style={{ height: size, width: size, fontSize: size * 0.34 }}
    >
      {url && failed !== url ? (
        <img
          alt={player.name}
          src={url}
          className="w-full h-full object-cover object-top"
          onError={() => setFailed(url)}
        />
      ) : (
        player.name
          .split(/\s+/)
          .slice(0, 2)
          .map((s) => s[0])
          .join("")
          .toUpperCase()
      )}
    </span>
  );
}

export function Career({ player: p }: { player: Player }) {
  const stats = p.profileSource ? p.stats : undefined;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="eyebrow opacity-80">T20 career</span>
        {p.profileSource ? (
          <a target="_blank" rel="noreferrer" className="text-xs underline" href={p.profileSource}>
            IPL.com ↗
          </a>
        ) : (
          <span className="text-xs opacity-70">Profile unavailable</span>
        )}
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-7 gap-y-3 text-center">
        {[
          ["Matches", stats?.matches],
          ["Runs", stats?.runs],
          ["Bat avg", stats?.battingAverage],
          ["Strike rate", stats?.strikeRate],
          ["Wickets", stats?.wickets],
          ["Economy", stats?.economyRate],
          ["Bowl avg", stats?.bowlingAverage],
        ].map(([label, val]) => (
          <div key={label} className="border-r border-current/10 last:border-0">
            <div className="text-[11px] opacity-80">{label}</div>
            <b className="text-base tabular-nums">{val ?? "—"}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

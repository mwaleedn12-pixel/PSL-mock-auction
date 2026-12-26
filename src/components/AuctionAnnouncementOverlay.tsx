"use client";

import { soundEngine } from "@/lib/audio";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useAuction } from "@/context/AuctionContext";
import { colors, leagueMoney, teamName } from "@/app/admin/model";
import { Crest, Photo } from "@/app/admin/ui";

import { hasClip, warmHook, playHook } from "@/lib/anthem";

// Keep playback mounted across tab changes, even if the host checks squads mid-sale.
export function SaleAudio() {
  const { announcementOverlay:lot, highestBid, settings } = useAuction();
  const team = lot?.franchise;
  const audio = useSyncExternalStore(
    soundEngine.subscribe,
    () => soundEngine.isEnabled(),
    () => false,
  );
  const enabled = settings.playTeamAnthem !== false && audio;
  const leader = highestBid?.franchiseId;
  useEffect(() => {
    if (enabled && leader) warmHook(soundEngine.audioContext(), leader);
  }, [leader, enabled]);
  const clip = enabled && lot?.type === "sold" && hasClip(team?.id) ? team?.id : undefined;
  useEffect(() => {
    if (!clip || !lot?.expiresAt || lot.expiresAt <= Date.now()) return;
    soundEngine.silenceForAnthem(lot.expiresAt);
    soundEngine.unlock();
    return playHook(soundEngine.audioContext(), clip, lot.expiresAt, false, lot.anthemClip, lot.startedAt);
  }, [clip, lot?.id, lot?.expiresAt, lot?.anthemClip, lot?.startedAt]);
  return null;
}

export function AuctionAnnouncementOverlay() {
  const {
    announcementOverlay: lot,
    authenticatedFranchiseId,
    settings,
  } = useAuction();
  const [expired, setExpired] = useState<string>();
  useEffect(() => {
    if (!lot?.expiresAt) return;
    const handle = setTimeout(
      () => setExpired(lot.id),
      Math.max(0, lot.expiresAt - Date.now()),
    );
    return () => clearTimeout(handle);
  }, [lot]);
  const team = lot?.franchise;
  if (
    !lot ||
    (expired && expired === lot.id) ||
    (lot.expiresAt && lot.expiresAt <= Date.now())
  )
    return null;
  return (
    <div role="status" className="hd-sale"
      style={team ? colors(team) : undefined}
    >
      {team &&
        Array.from({ length: 18 }, (_, i) => (
          <i
            key={i}
            style={{
              left: 12 + ((i * 37) % 76) + "%",
              animationDelay: (i % 7) * 0.11 + "s",
            }}
          />
        ))}
      <div>
        {team ? <Crest team={team} /> : <Photo p={lot.player} />}
        <strong>
          {!team
            ? "Unsold"
            : team.id === authenticatedFranchiseId
              ? "You won!"
              : "Sold!"}
        </strong>
        <h2>{lot.player.name}</h2>
        {team && (
          <p>
            {teamName(team)} ·{" "}
            {leagueMoney(settings)(lot.amount ?? lot.player.soldPrice ?? 0)}
          </p>
        )}
      </div>
    </div>
  );
}

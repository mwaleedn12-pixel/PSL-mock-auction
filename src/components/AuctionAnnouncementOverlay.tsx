"use client";

import { useEffect, useState } from "react";
import { useAuction } from "@/context/AuctionContext";
import { colors, leagueMoney, teamName } from "@/app/admin/model";
import { Crest, Photo } from "@/app/admin/ui";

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
  if (
    !lot ||
    (expired && expired === lot.id) ||
    (lot.expiresAt && lot.expiresAt <= Date.now())
  )
    return null;
  const team = lot.franchise;
  return (
    <div
      role="status"
      className="hd-sale"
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

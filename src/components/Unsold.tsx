"use client";
import { useState } from "react";
import { useAuction } from "@/context/AuctionContext";
import { formatPKR } from "@/lib/rules";

export function Unsold() {
  const {
    auctionStatus,
    players,
    activeFranchise,
    role,
    nominate,
    nominations,
    settings,
    reEnterUnsoldPlayers,
  } = useAuction();
  const [custom, setCustom] = useState<string[] | null>(null);
  const pool = players.filter((p) => p.status === "unsold");
  const selected = settings.reEnterUnsoldRule === "selected";
  if (
    auctionStatus !== "Completed" ||
    !pool.length ||
    settings.reEnterUnsoldRule === "none" ||
    role === "spectator" ||
    (!selected && activeFranchise)
  )
    return null;
  const picks = activeFranchise
    ? nominations[activeFranchise.id] || []
    : (custom ?? Array.from(new Set(Object.values(nominations).flat())));
  return (
    <section className="panel space-y-4">
      <h2>{activeFranchise ? "Nominate players for another round" : "Unsold round"}</h2>
      {selected && (
        <>
          <p className="muted">
            {activeFranchise
              ? "Your nominations go to the admin."
              : "Owner nominations are preselected. Adjust the selection before restarting."}
          </p>
          {custom && !activeFranchise && (
            <button className="quiet" onClick={() => setCustom(null)}>
              Use latest nominations
            </button>
          )}
          <div className="max-h-72 overflow-auto">
            {pool.map((p) => (
              <label key={p.id} className="flex gap-3 items-center py-2 border-b">
                <input
                  type="checkbox"
                  checked={picks.includes(p.id)}
                  onChange={(e) =>
                    activeFranchise
                      ? nominate(p.id, e.target.checked)
                      : setCustom(e.target.checked ? [...picks, p.id] : picks.filter((id) => id !== p.id))
                  }
                />
                {p.name} <span className="muted">{formatPKR(p.basePrice)}</span>
                <span className="ml-auto">
                  {Object.keys(nominations)
                    .filter((t) => nominations[t].includes(p.id))
                    .join(", ")
                    .toUpperCase()}
                </span>
              </label>
            ))}
          </div>
        </>
      )}
      {role === "admin" && (
        <button
          className="action"
          disabled={selected && !picks.length}
          onClick={() => reEnterUnsoldPlayers(selected ? picks : undefined, settings.unsoldDiscountPercent)}
        >
          Reopen bidding · {selected ? picks.length : pool.length} players
        </button>
      )}
    </section>
  );
}

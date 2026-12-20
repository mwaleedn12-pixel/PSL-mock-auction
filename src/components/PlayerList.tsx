"use client";
import { useState } from "react";
import { useAuction } from "@/context/AuctionContext";
import { formatPKR } from "@/lib/rules";
import { Heart } from "lucide-react";
import { Portrait } from "./PlayerProfile";
import { PlayerDetailModal } from "./PlayerDetailModal";
import { Player } from "@/types/auction";
import Link from "next/link";

export function Wish({ player }: { player: Player }) {
  const { watchlists, activeFranchise, toggleWatchlist } = useAuction();
  if (!activeFranchise) return null;
  const chosen = watchlists.some((w) => w.playerId === player.id);
  return (
    <button
      title="Wishlist"
      aria-label={"Wishlist " + player.name}
      aria-pressed={chosen}
      className="p-2"
      onClick={() => toggleWatchlist(activeFranchise.id, player.id)}
    >
      <Heart size={19} fill={chosen ? "#f05170" : "none"} color={chosen ? "#f05170" : "currentColor"} />
    </button>
  );
}
export function PlayerList({ compact = false }: { compact?: boolean }) {
  const { role, players, franchises, watchlists, auctionStatus, setPool, currentPlayer } = useAuction();
  const [filter, setFilter] = useState(compact ? "Available" : "All"),
    [q, search] = useState(""),
    [id, open] = useState("");
  const owner = role === "team_owner",
    edit = role === "admin" && auctionStatus === "Ready";
  const filters = [
    "All",
    "Available",
    "Sold",
    "Unsold",
    "Retained",
    "Direct signings",
    ...(owner ? ["Wishlist"] : []),
  ];
  const matches = (p: Player, t: string) =>
    t === "All" ||
    (t === "Wishlist"
      ? watchlists.some((w) => w.playerId === p.id)
      : t === "Available"
        ? p.status === "upcoming"
        : t === "Direct signings"
          ? p.status === "direct_signing"
          : p.status === t.toLowerCase());
  const list = players.filter(
    (p) => matches(p, filter) && p.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const update = (p: Player, patch: Partial<Player>) =>
    setPool(players.map((x) => (x.id === p.id ? { ...p, ...patch } : x)));
  return (
    <section className="panel player-pool space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h2>Player pool</h2>
        <input
          className="field sm:!w-56"
          aria-label="Search players"
          placeholder="Search players"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        {edit && (
          <Link href="/import" className="action">
            Add players
          </Link>
        )}
      </div>
      <div className="tabbar">
        {filters.map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f} · {players.filter((p) => matches(p, f)).length}
          </button>
        ))}
      </div>
      <div className="overflow-auto max-h-[560px]">
        <table className="board">
          <thead className="sticky top-0 z-10">
            <tr>
              <th>Player</th>
              <th>Role</th>
              <th>Eligibility</th>
              <th>Team / status</th>
              <th>Price (PKR)</th>
              {owner && <th>Wishlist</th>}
            </tr>
          </thead>
          <tbody>
            {list.slice(0, compact ? 35 : list.length).map((p) => {
              const canEdit = edit && !compact && p.status === "upcoming";
              return (
                <tr key={p.id}>
                  <td>
                    <button
                      className="flex items-center gap-2 font-bold hover:underline"
                      onClick={() => open(p.id)}
                    >
                      <Portrait player={p} size={34} />
                      {p.name}
                    </button>
                  </td>
                  <td>
                    {p.primaryRole}
                    <div className="muted">{p.nationality}</div>
                  </td>
                  <td>
                    {canEdit ? (
                      <div className="flex gap-3">
                        <label>
                          <input
                            type="checkbox"
                            checked={!!p.isUnder23 && !!p.isUncapped}
                            onChange={(e) =>
                              update(p, { isUnder23: e.target.checked, isUncapped: e.target.checked })
                            }
                          />{" "}
                          Uncapped U23
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={p.category === "Emerging"}
                            onChange={(e) =>
                              update(p, { category: e.target.checked ? "Emerging" : "Supplementary" })
                            }
                          />{" "}
                          Emerging
                        </label>
                      </div>
                    ) : (
                      <>
                        {p.category}
                        {p.isUnder23 && p.isUncapped ? " · U23" : ""}
                      </>
                    )}
                  </td>
                  <td>
                    {franchises.find((f) => f.id === p.soldToFranchiseId)?.shortName}{" "}
                    {auctionStatus === "Live" && currentPlayer?.id === p.id ? "On the table" : p.status}
                  </td>
                  <td>
                    {canEdit ? (
                      <input
                        className="field !w-36"
                        type="number"
                        aria-label={"Base price " + p.name}
                        min="1"
                        defaultValue={p.basePrice}
                        onBlur={(e) => {
                          const price = Number(e.target.value);
                          if (Number.isSafeInteger(price) && price > 0 && price !== p.basePrice)
                            update(p, { basePrice: price, currentPrice: price });
                          else e.target.value = String(p.basePrice);
                        }}
                      />
                    ) : (
                      formatPKR(p.soldPrice ?? p.basePrice)
                    )}
                  </td>
                  {owner && (
                    <td>
                      <Wish player={p} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!list.length && <p className="text-center muted py-5">No players in this view.</p>}
      </div>
      {compact && list.length > 35 && (
        <Link className="quiet" href="/players">
          See all players →
        </Link>
      )}
      <PlayerDetailModal player={players.find((p) => p.id === id) ?? null} onClose={() => open("")} />
    </section>
  );
}

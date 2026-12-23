import { useState, type ReactNode } from "react";
import { Download, Search } from "lucide-react";
import type { Player } from "@/types/auction";
import { isIPL,currency } from "@/data/ipl";
import { useDesk, leagueMoney, roles, roleList, signed } from "./model";
import { Photo } from "./ui";

import { playerColors } from "@/components/PlayerIdentity";

export async function exportRows(rows: object[], sheet: string) {
  const x = await import("xlsx");
  const wb = x.utils.book_new();
  x.utils.book_append_sheet(wb, x.utils.json_to_sheet(rows), sheet);
  x.writeFile(wb, "Hammerdown - " + sheet + ".xlsx");
}
export function PlayerGrid({
  players,
  mine,
  history = false,
  action,
}: {
  players: Player[];
  mine?: string;
  history?: boolean;
  action?: (p: Player) => ReactNode;
}) {
  const {room:{settings}}=useDesk();
  const money=leagueMoney(settings);
  const local=isIPL(settings)?"Indian":"Pakistani";
  const [limit, more] = useState(36);
  const [query, search] = useState(""),
    [sort, order] = useState("Name (A–Z)"),
    [filters, select] = useState(["", "", ""]),
    [uncapped, toggle] = useState(false),
    [status, setStatus] = useState("");
  const tiers = Array.from(new Set(players.map((p) => p.basePrice))).sort(
    (a, b) => b - a,
  );
  const groups = [
    {
      label: "Role",
      options: ["", ...roleList],
      read: (p: Player) => p.primaryRole as string,
    },
    {
      label: "Base price",
      options: ["", ...tiers.map(money)],
      read: (p: Player) => money(p.basePrice),
    },
    {
      label: "Players",
      options: ["", local, "Overseas"],
      read: (p: Player) => (p.isOverseas ? "Overseas" : local),
    },
  ];
  const statuses = ["", "Available", "Signed", ...(mine ? ["Yours"] : [])];
  function match(p: Player, value: string) {
    return (
      !value ||
      (value === "Yours"
        ? p.soldToFranchiseId === mine
        : value === "Signed"
          ? signed(p)
          : p.status === "upcoming")
    );
  }
  const visible = players.filter(
    (p) =>
      (p.name + " " + p.nationality)
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (history ||
        (groups.every(({ read }, i) => !filters[i] || filters[i] === read(p)) &&
          (!uncapped || p.isUncapped) &&
          match(p, status))),
  );
  visible.sort((a, b) =>
    sort === "Name (Z–A)"
      ? b.name.localeCompare(a.name)
      : (sort === "Price (high first)"
          ? b.basePrice - a.basePrice
          : sort === "Price (low first)"
            ? a.basePrice - b.basePrice
            : 0) || a.name.localeCompare(b.name),
  );
  return (
    <>
      <div className="ad-wrap hd-player-search">
        <label>
          <Search />
          <input
            type="search"
            aria-label="Search name or country"
            placeholder="Search name or country"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Sort players"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {[
            "Name (A–Z)",
            "Name (Z–A)",
            "Price (high first)",
            "Price (low first)",
          ].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <button
          className="ad-btn"
          disabled={!visible.length}
          onClick={() =>
            exportRows(
              visible.map((p) => ({
                Name: p.name,
                Role: p.primaryRole,
                Country: p.nationality,
                [(history ? "Last price" : "Base price")+" ("+currency(settings)+")"]:
                  p.basePrice,
                Uncapped: p.isUncapped ? "Yes" : "No",
                "Batting hand": p.battingStyle,
                "Bowling style": p.bowlingStyle,
              })),
              history ? "Last season" : "Players",
            )
          }
        >
          <Download />
          Export to Excel ({visible.length})
        </button>
      </div>
      {!history && (
        <div className="hd-catalogue-filters">
          {groups.map(({ label, options, read }, i) => (
            <div key={label}>
              <strong>{label}</strong>
              <div>
                {options.map((o) => (
                  <button
                    key={o}
                    aria-pressed={filters[i] === o}
                    onClick={() =>
                      select(filters.map((v, j) => (i === j ? o : v)))
                    }
                  >
                    {!o
                      ? i
                        ? "Any"
                        : "All"
                      : i === 0
                        ? roles[o as Player["primaryRole"]] +
                          " " +
                          (o === "Wicketkeeper"
                            ? "Keepers"
                            : o === "All-Rounder"
                              ? "All-rounders"
                              : o + "s")
                        : o === "Overseas"
                          ? "✈ Overseas"
                          : o}
                    <b>{players.filter((p) => !o || read(p) === o).length}</b>
                  </button>
                ))}
                {i === 2 && (
                  <button
                    aria-pressed={uncapped}
                    onClick={() => toggle(!uncapped)}
                  >
                    🌟 Uncapped only{" "}
                    <b>{players.filter((p) => p.isUncapped).length}</b>
                  </button>
                )}
              </div>
            </div>
          ))}
          <div>
            <strong>Signing status</strong>
            <div>
              {statuses.map((o) => (
                <button
                  key={o}
                  aria-pressed={status === o}
                  onClick={() => setStatus(o)}
                >
                  {o || "All"}
                  <b>{players.filter((p) => match(p, o)).length}</b>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {!visible.length && <p className="ad-empty">No matching players.</p>}
      <div className="hd-catalogue-grid">
        {visible.slice(0,limit).map((p) => (
          <article key={p.id} className="hd-sweep hd-player-card" style={playerColors(p)}>
            <Photo p={p} />
            <div>
              <strong>{p.name}</strong>
              <div className="hd-tags">
                <em>
                  {roles[p.primaryRole]} {p.primaryRole}
                </em>
                {p.isOverseas && <em>✈ Overseas</em>}
                {p.isUncapped && <em className="uncapped">🌟 Uncapped</em>}
                <span>
                  {p.nationality}
                </span>
                {!history && p.status !== "upcoming" && (
                  <em>{signed(p) ? "🔒 Signed" : p.status}</em>
                )}
              </div>
              <small>
                {[p.battingStyle, p.bowlingStyle].filter(Boolean).join(" · ")}
              </small>
            </div>
            <aside>
              <small>{history ? "Last price" : "Base"}</small>
              <b>{money(p.basePrice)}</b>
            </aside>
            {action?.(p)}
          </article>
        ))}
      </div>
      {visible.length>limit && <button className="ad-btn" onClick={()=>more(n=>n+36)}>Show more players · {visible.length-limit} remaining</button>}
    </>
  );
}

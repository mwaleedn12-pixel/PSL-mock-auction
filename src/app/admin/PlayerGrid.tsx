import { useMemo, useState, type ReactNode } from "react";
import { Download, Search, SlidersHorizontal, X } from "lucide-react";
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
  watched,
  liveId,
}: {
  players: Player[];
  mine?: string;
  history?: boolean;
  action?: (p: Player) => ReactNode;
  watched?: Set<string>;
  liveId?: string;
}) {
  const {room:{settings, franchises}}=useDesk();
  const [expanded, expand] = useState(false);
  const [onlySaved, showSaved] = useState(false);
  const money=leagueMoney(settings);
  const local=isIPL(settings)?"Indian":"Pakistani";
  const [limit, more] = useState(36);
  const [query, search] = useState(""),
    [sort, order] = useState("Name (A–Z)"),
    [filters, select] = useState(["", "", ""]),
    [uncapped, toggle] = useState(false),
    [status, setStatus] = useState("");
  const active = filters.filter(Boolean).length + Number(uncapped) + Number(!!status);
  const reset = () => {
    search("");
    select(["", "", ""]);
    toggle(false);
    setStatus("");
    showSaved(false);
    more(36);
  };
  const { tiers, counts, rows } = useMemo(() => {
    const tiers = Array.from(new Set(players.map(p => p.basePrice))).sort((a,b) => b-a);
    const counts = new Map<string,number>();
    const format = leagueMoney(settings);
    const rows = players.map(p => {
      const state = p.id === liveId || p.status === "live" ? "Live"
        : signed(p) ? "Signed" : p.status === "sold" ? "Sold"
        : p.status === "unsold" ? "Unsold" : "Available";
      const labels = [p.primaryRole, format(p.basePrice), p.isOverseas ? "Overseas" : local, state];
      if (mine && p.soldToFranchiseId === mine) labels.push("Yours");
      if (p.isUncapped) labels.push("Uncapped");
      for (const key of labels) counts.set(key, (counts.get(key) || 0) + 1);
      return { p, labels, text: (p.name + " " + p.nationality).toLowerCase() };
    });
    return { tiers, counts, rows };
  }, [players, mine, liveId, local, settings]);
  const count = (key:string) => key ? counts.get(key) ?? 0 : players.length;
  const groups = [
    {
      label: "Role",
      options: ["", ...roleList],
    },
    {
      label: "Base price",
      options: ["", ...tiers.map(money)],
    },
    {
      label: "Players",
      options: ["", local, "Overseas"],
    },
  ];
  const statuses = ["", "Available", "Signed", "Sold", "Unsold", ...(count("Live") || status === "Live" ? ["Live"] : []), ...(mine ? ["Yours"] : [])];
  const needle = query.trim().toLowerCase();
  const visible = useMemo(() => {
    const filtered = rows.filter(({p, text, labels}) =>
      text.includes(needle) && (!onlySaved || watched?.has(p.id)) &&
      (history || (filters.every((key,i) => !key || key === labels[i]) &&
        (!uncapped || p.isUncapped) && (!status || labels.includes(status))))
    ).map(row => row.p);
    return filtered.sort((a, b) => {
      if (sort === "Name (Z–A)") return b.name.localeCompare(a.name);
      const delta = sort === "Price (high first)" ? b.basePrice - a.basePrice
        : sort === "Price (low first)" ? a.basePrice - b.basePrice : 0;
      return delta || a.name.localeCompare(b.name);
    });
  }, [rows, needle, onlySaved, watched, history, filters, uncapped, status, sort]);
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
      <div className="hd-pool-toolbar">
        {!history && <button className="ad-btn hd-filter-trigger" aria-expanded={expanded} onClick={() => expand(!expanded)}>
          <SlidersHorizontal/> Filters {active || ""}
        </button>}
        {watched && <button className="ad-btn" aria-pressed={onlySaved} onClick={() => showSaved(!onlySaved)}>
          ★ Wishlist ({players.filter(p => watched.has(p.id)).length})
        </button>}
        <span role="status">{visible.length} of {players.length} players</span>
        {!!(active || query || onlySaved) && <button className="ad-btn" onClick={reset}><X/> Clear all</button>}
      </div>
      {!history && (
        <div className="hd-catalogue-filters" data-expanded={expanded}>
          {groups.map(({ label, options }, i) => (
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
                    <b>{count(o)}</b>
                  </button>
                ))}
                {i === 2 && (
                  <button
                    aria-pressed={uncapped}
                    onClick={() => toggle(!uncapped)}
                  >
                    🌟 Uncapped only{" "}
                    <b>{count("Uncapped")}</b>
                  </button>
                )}
              </div>
            </div>
          ))}
          <div>
            <strong>Status</strong>
            <div>
              {statuses.map((o) => (
                <button
                  key={o}
                  aria-pressed={status === o}
                  onClick={() => setStatus(o)}
                >
                  {o || "All"}
                  <b>{count(o)}</b>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {!visible.length && <p className="ad-empty">{onlySaved && !watched?.size ? "Select the star on a player to add them to your wishlist." : "No players match these filters."}</p>}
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
                {!history && (p.status !== "upcoming" || p.id === liveId) && (
                  <em>{p.id === liveId ? "Live" : signed(p) ? "🔒 Signed" : p.status}
                    {p.soldToFranchiseId && " · " + (franchises.find(f => f.id === p.soldToFranchiseId)?.shortName || p.soldToFranchiseId)}</em>
                )}
              </div>
              <small>
                {[p.battingStyle, p.bowlingStyle].filter(Boolean).join(" · ")}
              </small>
            </div>
            <aside>
              <small>{history ? "Last price" : p.status === "sold" ? "Sold" : "Base"}</small>
              <b>{money(!history && p.status === "sold" ? p.soldPrice ?? p.currentPrice : p.basePrice)}</b>
            </aside>
            {action?.(p)}
          </article>
        ))}
      </div>
      {visible.length>limit && <button className="ad-btn" onClick={()=>more(n=>n+36)}>Show more players · {visible.length-limit} remaining</button>}
    </>
  );
}

import { currency, isIPL, iplHistory, iplPlayers } from "@/data/ipl";
import { leagueTeams } from "./model";
import { useState } from "react";
import {
  ChevronDown,
  Shield,
  Users,
  Trash2,
  Download,
  Upload,
  Link2,
} from "lucide-react";
import { PSL_11_SQUADS } from "@/data/psl11Squads";
import { FULL_CATALOGUE } from "@/data/initialPlayers";
import type { Player, AuctionSettings } from "@/types/auction";
import { code, colors, teamName, teams, useDesk, type Popup } from "./model";
import { Actions, ModalBox, Crest, Badge } from "./ui";
import { PlayerGrid, exportRows } from "./PlayerGrid";
type Rows = NonNullable<AuctionSettings["lastSeason"]>;
export const defaults: Rows = Object.entries(PSL_11_SQUADS).flatMap(([team, squad]) =>
  squad.map((p) => ({ team, name: p.name, price: p.pricePKR })),
);
export const historyRows = (settings:AuctionSettings):Rows=>settings.lastSeason ?? (isIPL(settings)?iplHistory:defaults);
const clean = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase();
export function linkHistory(players: Player[], rows: Rows) {
  const links = new Map<string, Rows[number]>();
  const byId = new Map(players.map((p) => [p.id, p]));
  const byName = new Map<string, Player | null>();
  for (const p of players)
    byName.set(clean(p.name), byName.has(clean(p.name)) ? null : p);
  for (const row of rows) {
    const player = row.playerId
      ? byId.get(row.playerId)
      : byName.get(clean(row.name)) ?? (rows === defaults
          ? byId.get(FULL_CATALOGUE.find(p=>clean(p.name)===clean(row.name) && p.previousFranchiseId===row.team)?.id || "")
          : undefined);
    if (player) links.set(player.id, row);
  }
  return links;
}
export function applyHistory(players: Player[], settings: AuctionSettings) {
  const teams=leagueTeams(settings);
  const links = linkHistory(players, historyRows(settings));
  return players.map((p) => {
    const row = links.get(p.id),
      t = teams.find((t) => t.id === row?.team);
    return {
      ...p,
      previousFranchiseId: row?.team,
      lastPSLPrice: row?.price,
      lastPSLTeam: t && teamName(t),
    };
  });
}
function Picker({
  rows,
  select,
  id,
}: {
  rows: Rows;
  select: (id: string) => void;
  id?: string;
}) {
  const teams=leagueTeams(useDesk().room.settings);
  return (
    <div className="ad-picker">
      {teams.map((t) => {
        const count = rows.filter((r) => r.team === t.id).length;
        return count ? (
          <button
            key={t.id}
            style={colors(t)}
            aria-pressed={!id || id === t.id}
            onClick={() => select(t.id)}
          >
            <img alt={teamName(t)} src={t.logo} />
            {code(t)} <b>{count}</b>
          </button>
        ) : null;
      })}
    </div>
  );
}
export function HistoryPanel() {
  const {
    room: { players, settings },
    show,
    locked,
    save,
  } = useDesk();
  const teams=leagueTeams(settings);
  const rows=historyRows(settings);
  const count = rows.length - linkHistory(players, rows).size;
  return (
    <details className="ad-history hd-history" open>
      <summary className="ad-line">
        <Shield />
        {isIPL(settings)?"IPL 2026 auction purchases":"Previous season squads"}{" "}
        <small>
          {rows.length} players · {new Set(rows.map((r) => r.team)).size} teams{" "}
          {count > 0 && <b> · {count} unmatched</b>}
        </small>
        <ChevronDown />
      </summary>
      <div className="ad-wrap">
        <button
          className="ad-btn"
          disabled={locked}
          onClick={() => show("historyUpload")}
        >
          <Upload />
          {rows.length ? "Upload again" : "Upload squads"}
        </button>
        <button
          className="ad-btn"
          onClick={() =>
            exportRows(
              (isIPL(settings)?iplHistory:defaults).map((r) => ({
                Team: code(teams.find((t) => t.id === r.team)!),
                Name: r.name,
                ["Price ("+currency(settings)+")"]: r.price,
              })),
              "Last season",
            )
          }
        >
          <Download />
          Template
        </button>
        {rows.length ? (
          <>
            <button className="ad-btn" onClick={() => show("history")}>
              <Users />
              See squads
            </button>
            <button
              className="ad-btn"
              disabled={locked || !players.length || !count}
              onClick={() => show("historyLink")}
            >
              <Link2 />
              Link player names
            </button>
            <button
              className="ad-btn"
              disabled={locked}
              onClick={() => show("historyRemove")}
            >
              <Trash2 />
              Remove
            </button>
          </>
        ) : null}
        {settings.lastSeason !== undefined && (
          <button
            className="ad-btn"
            disabled={locked}
            onClick={() =>
              save({
                settings: { ...settings, lastSeason: undefined },
                players,
              })
            }
          >
            Restore {isIPL(settings)?"IPL purchases":"PSL 11 squads"}
          </button>
        )}
      </div>
      <Picker
        rows={rows}
        select={(id) =>
          show("history", { team: teams.find((t) => t.id === id) })
        }
      />
      <small>
        Changes to last season’s squads and player links apply only to this
        auction.
      </small>
    </details>
  );
}
export function HistoryDialog({ popup }: { popup: Popup }) {
  const {
    room: { players, settings },
    save,
    locked,
    notice,
  } = useDesk();
  const teams=leagueTeams(settings);
  const rows=historyRows(settings);
  const links = linkHistory(players, rows),
    matched = new Set(Array.from(links.values()));
  const unmatched = rows.filter((r) => !matched.has(r));
  const [id, select] = useState(popup.team?.id || rows[0]?.team);
  const [source, from] = useState(0),
    [target, to] = useState("");
  const [upload, prepare] = useState<Rows>([]);
  const write = (lastSeason: Rows) =>
    !locked && save({ settings: { ...settings, lastSeason }, players });
  if (popup.kind === "historyRemove")
    return (
      <ModalBox title="Remove last season’s squads?">
        <p>
          This clears the previous prices and team links for this auction.
          Current squads stay in place.
        </p>
        <Actions
          label="Remove squads"
          disabled={locked}
          onSave={() => write([])}
        />
      </ModalBox>
    );
  if (popup.kind === "historyUpload")
    return (
      <ModalBox title="Upload last season’s squads">
        <p>
          Use the template with Team, Name and Price ({currency(settings)}) columns. Uploading
          replaces previous squads and custom links.
        </p>
        <input
          type="file"
          accept=".xlsx,.csv"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            prepare([]);
            if (!file) return;
            try {
              const x = await import("xlsx"),
                book = x.read(await file.arrayBuffer()),
                entries = x.utils.sheet_to_json<Record<string, string>>(
                  book.Sheets[book.SheetNames[0]],
                );
              const used = new Set<string>();
              const list = entries.map((r, i) => {
                const t = teams.find((t) =>
                  [code(t), teamName(t), t.id].some(
                    (n) => clean(n) === clean(String(r.Team)),
                  ),
                );
                const name = String(r.Name ?? "").trim(),
                  price = Number(r["Price ("+currency(settings)+")"]);
                if (
                  !t ||
                  !name ||
                  used.has(clean(name)) ||
                  !Number.isSafeInteger(price) ||
                  price <= 0
                )
                  throw Error(
                    "Check the team, name and price on row " +
                      (i + 2) +
                      ". Names must be unique.",
                  );
                used.add(clean(name));
                return { team: t.id, name, price };
              });
              prepare(list);
            } catch (err) {
              notice(
                err instanceof Error
                  ? err.message
                  : "Could not read this file.",
              );
            }
          }}
        />
        <Actions
          label={"Import " + upload.length + " players"}
          disabled={locked || !upload.length}
          onSave={() => write(upload)}
        />
      </ModalBox>
    );
  if (popup.kind === "historyLink")
    return (
      <ModalBox title="Link player names">
        <label className="ad-field">
          Last season’s player
          <select value={source} onChange={(e) => from(+e.target.value)}>
            {unmatched.map((r, i) => (
              <option key={r.name} value={i}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="ad-field">
          Player in this auction
          <select value={target} onChange={(e) => to(e.target.value)}>
            <option value="">Choose a player</option>
            {players
              .filter((p) => !links.has(p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.nationality}
                </option>
              ))}
          </select>
        </label>
        <Actions
          label="Save link"
          disabled={!target || !unmatched[source] || locked}
          onSave={() =>
            write(
              rows.map((r) =>
                r === unmatched[source] ? { ...r, playerId: target } : r,
              ),
            )
          }
        />
      </ModalBox>
    );
  const squad = rows
    .filter((r) => r.team === id)
    .map((r) => {
      const p =
        players.find((p) => links.get(p.id) === r) ||
        (isIPL(settings)?iplPlayers:FULL_CATALOGUE).find((p) => clean(p.name) === clean(r.name));
      const old = PSL_11_SQUADS[id]?.find((p) => p.name === r.name);
      return {
        row: r,
        player:
          p || old
            ? ({
                ...p,
                name: r.name,
                id: r.name,
                basePrice: r.price,
                primaryRole: p?.primaryRole || old?.role,
                nationality: p?.nationality || old?.nationality,
                isOverseas: p?.isOverseas ?? old?.isOverseas,
                status: "upcoming",
              } as Player)
            : null,
      };
    });
  const team = teams.find((t) => t.id === id)!;
  return (
    <ModalBox wide title="Last season’s squads">
      <Picker rows={rows} select={select} id={id} />
      <div className="ad-line ad-squad ad-themed" style={colors(team)}>
        <Crest team={team} />
        <h3>{teamName(team)}</h3>
        <Badge>{squad.length}</Badge>
      </div>
      <PlayerGrid
        key={id}
        history
        players={squad.flatMap((r) => (r.player ? [r.player] : []))}
      />
      {squad.map(({ row, player }) =>
        player ? null : (
          <p key={row.name}>
            {row.name} · {currency(settings)} {row.price.toLocaleString()}
          </p>
        ),
      )}
    </ModalBox>
  );
}

import { ChevronDown, Download } from "lucide-react";
import { currency } from "@/data/ipl";
import { playerColors } from "@/components/PlayerIdentity";
import { useAuction } from "@/context/AuctionContext";
import {
  leagueMoney,
  roster,
  teamName,
  acquired,
  cost,
  colors,
} from "../admin/model";
import { Badge, Crest, PanelTitle, Photo } from "../admin/ui";
export function Standings() {
  const { franchises, players, currentPlayer, activeFranchise, auctionStatus, settings } =
    useAuction();
  const money=leagueMoney(settings);
  const liveId = auctionStatus === "Live" || auctionStatus === "Paused" ? currentPlayer?.id : undefined;
  const sold = players.filter((p) => p.status === "sold");
  const teams = franchises
    .map((team) => {
      const squad = roster(players, team);
      return {
        team,
        squad,
        spent: squad
          .filter((p) => p.status === "sold")
          .reduce((n, p) => n + cost(p), 0),
      };
    })
    .sort(
      (a, b) =>
        b.squad.length-a.squad.length || b.spent-a.spent || a.team.name.localeCompare(b.team.name),
    );
  const download = () => {
    const rows = [
      ["Team", "Player", "Role", "Status", "Price ("+currency(settings)+")", "Base ("+currency(settings)+")"],
      ...players.map((p) => [
        franchises.find((t) => t.id === p.soldToFranchiseId)?.name || "",
        p.name,
        p.primaryRole,
        p.soldToFranchiseId ? acquired(p) : p.status,
        p.soldToFranchiseId ? cost(p) : "",
        p.basePrice,
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "Hammerdown-results.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <>
      <PanelTitle
        title={
          auctionStatus === "Completed" ? "Final results" : "Standings so far"
        }
      >
        <Badge>{auctionStatus}</Badge>
        <button className="ad-btn" onClick={download}>
          <Download /> Download CSV
        </button>
      </PanelTitle>
      <div className="ad-wrap">
        <Badge>{sold.length} sold</Badge>
        <Badge>
          {money(sold.reduce((n, p) => n + cost(p), 0))} spent at auction
        </Badge>
        <Badge>
          {players.filter((p) => p.status === "upcoming" && p.id !== liveId).length} {auctionStatus === "Completed" ? "unopened" : "still to come"}
        </Badge>
        <Badge>
          {teams.filter((t) => t.squad.length >= settings.minSquadSize).length}{" "}
          of {teams.length} at minimum size
        </Badge>
      </div>
      {teams.map(({ team, squad, spent },rank) => (
        <details
          key={team.id}
          className="ad-team ad-themed hd-standing hd-sweep"
          style={colors(team)}
        >
          <summary>
            <span className="hd-result-team">
              <b className="hd-rank">{rank+1}</b>
              <Crest team={team} />
              <strong>{teamName(team)}{team.id === activeFranchise?.id && " · You"}</strong>
            </span>
            <span className="hd-result-size">
              <span>{squad.length}/{settings.maxSquadSize} players · {squad.filter(p => p.isOverseas).length} overseas</span>
              <progress aria-label={teamName(team) + " squad size"} max={settings.maxSquadSize} value={squad.length}/>
            </span>
            <span className="hd-result-money"><small>Auction spend</small><b>{money(spent)}</b></span>
            <span className="hd-result-money"><small>Purse left</small><b>{money(team.remainingPurse)}</b></span>
            <ChevronDown aria-hidden="true" />
          </summary>
          {squad.map((p) => (
            <div key={p.id} className="ad-row ad-line hd-player-card hd-sweep" style={playerColors(p)}>
              <Photo p={p} />
              <strong className="ad-grow">{p.name}</strong>
              <Badge>{acquired(p)}</Badge>
              <b>{money(cost(p))}</b>
            </div>
          ))}
          {!squad.length && <p>No players yet.</p>}
        </details>
      ))}
    </>
  );
}

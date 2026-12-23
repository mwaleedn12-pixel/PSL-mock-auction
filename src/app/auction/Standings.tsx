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
  money,
} from "../admin/model";
import { Badge, Crest, PanelTitle, Photo } from "../admin/ui";
export function Standings() {
  const { franchises, players, activeFranchise, auctionStatus, settings } =
    useAuction();
  const money=leagueMoney(settings);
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
          Download CSV
        </button>
      </PanelTitle>
      <div className="ad-wrap">
        <Badge>{sold.length} sold</Badge>
        <Badge>
          {money(sold.reduce((n, p) => n + cost(p), 0))} spent at auction
        </Badge>
        <Badge>
          {players.filter((p) => p.status === "upcoming").length} still to come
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
          <summary className="ad-wrap">
            <b className="hd-rank">{rank+1}</b><Crest team={team} />
            <strong className="ad-grow">
              {teamName(team)} {team.id === activeFranchise?.id ? "· you" : ""}
            </strong>
            <progress max={settings.maxSquadSize} value={squad.length}/>
            <Badge>
              {squad.length}/{settings.maxSquadSize} players
            </Badge>
            <Badge>{squad.filter((p) => p.isOverseas).length} overseas</Badge>
            <span>
              {money(spent)} spent · {money(team.remainingPurse)} left
            </span>
            ⌄
          </summary>
          {squad.map((p) => (
            <div key={p.id} className="ad-row ad-line hd-player-card hd-sweep" style={playerColors(p)}>
              <Photo p={p} />
              <strong className="ad-grow">{p.name}</strong>
              <Badge>{acquired(p)}</Badge>
              {money(cost(p))}
            </div>
          ))}
          {!squad.length && <p>No players yet.</p>}
        </details>
      ))}
    </>
  );
}

import { ChevronDown, Download } from "lucide-react";
import { useState } from "react";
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
  const [making,setMaking]=useState("");
  const [error,setError]=useState("");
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
  const topSale=sold.reduce<typeof sold[number]|undefined>((top,p)=>!top||cost(p)>cost(top)?p:top,undefined);
  const topTeam=teams.find(t=>t.team.id===topSale?.soldToFranchiseId);
  const mostSpent=teams.reduce((top,t)=>t.spent>top.spent?t:top,teams[0]);
  const largestPurse=teams.reduce((top,t)=>t.team.remainingPurse>top.team.remainingPurse?t:top,teams[0]);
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
  const report=async(format:"PDF"|"Excel")=>{
    if(making)return;
    setMaking(format);setError("");
    try{
      const {downloadResults}=await import("./resultsReport");
      await downloadResults(format,settings,teams);
    }catch{setError("Couldn't prepare the report. Please retry.")}
    finally{setMaking("")}
  };
  return (
    <>
      <PanelTitle
        title={
          auctionStatus === "Completed" ? "Final results" : "Standings so far"
        }
      >
        <Badge>{auctionStatus}</Badge>
        {auctionStatus==="Completed" && (["PDF","Excel"] as const).map(format=>
          <button className="ad-btn" key={format} disabled={!!making} onClick={()=>report(format)}>
            <Download/> {making===format?"Preparing…":"Download "+format}
          </button>)}
        <button className="ad-btn" onClick={download}>
          <Download /> Download CSV
        </button>
      </PanelTitle>
      {error && <p role="alert" className="ad-note">{error}</p>}
      {topSale && topTeam && <section className="hd-insights" aria-label="Auction highlights">
        <article style={colors(topTeam.team)}><b>Highest sale</b><strong>{topSale.name}</strong>
          <small>{money(cost(topSale))} · {teamName(topTeam.team)}</small></article>
        <article style={colors(mostSpent.team)}><b>Highest auction spend</b><strong>{teamName(mostSpent.team)}</strong>
          <small>{money(mostSpent.spent)} at auction</small></article>
        <article style={colors(largestPurse.team)}><b>Largest remaining purse</b><strong>{teamName(largestPurse.team)}</strong>
          <small>{money(largestPurse.team.remainingPurse)} available</small></article>
      </section>}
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

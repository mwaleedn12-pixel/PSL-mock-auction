"use client";
import { useState } from "react";
import { useAuction } from "@/context/AuctionContext";
import { FranchiseLogo } from "./FranchiseLogo";
import { formatPKR } from "@/lib/rules";
import { PSL_11_SQUADS, ROSTER_SOURCE, RETENTION_SOURCE } from "@/data/psl11Squads";

export function Psl11RetentionManager() {
  const a = useAuction();
  const [team, setTeam] = useState(a.activeFranchise?.id ?? "raw");
  const current = a.franchises.find((f) => f.id === team)!;
  const ready = a.auctionStatus === "Ready";
  return (
    <section className="desk panel space-y-4">
      <h2>PSL 11 contracts for PSL 12</h2>
      <p className="muted">
        11 February 2026 · Auction-day contracts, before replacements and trades. Retaining a player deducts
        the published price from that team's purse.{" "}
        <a className="underline" target="_blank" rel="noreferrer" href={ROSTER_SOURCE}>
          PCB squads
        </a>{" "}
        ·{" "}
        <a className="underline" target="_blank" rel="noreferrer" href={RETENTION_SOURCE}>
          Maaz Sadaqat price
        </a>
      </p>
      {team === "pz" && (
        <p className="muted">
          <a
            className="underline"
            target="_blank"
            rel="noreferrer"
            href="https://www.dawn.com/news/1972508/player-auction-for-pakistan-super-league-11-commences-in-lahore"
          >
            Kashif Ali joined through the development programme.
          </a>{" "}
          His price follows the PCB squad list.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {a.franchises.map((f) => (
          <button key={f.id} className={team === f.id ? "action" : "quiet"} onClick={() => setTeam(f.id)}>
            {f.shortName}
          </button>
        ))}
      </div>
      <div className="flex gap-3 items-center">
        <FranchiseLogo franchise={current} />
        <div>
          <h3>{current.name}</h3>
          {formatPKR(current.remainingPurse)} left · {current.squadCount} signed
        </div>
      </div>
      <div className="overflow-auto">
        <table className="board">
          <thead>
            <tr>
              <th>Player</th>
              <th>Contract type</th>
              <th>PSL 11 price</th>
              <th>PSL 12</th>
            </tr>
          </thead>
          <tbody>
            {PSL_11_SQUADS[team].map((p) => {
              const signed = a.players.find(
                (x) => x.name.toLowerCase() === p.name.toLowerCase() && x.status !== "upcoming",
              );
              return (
                <tr key={p.id}>
                  <td>
                    <b>{p.name}</b>
                  </td>
                  <td>{p.acquisitionType}</td>
                  <td>{p.pricePKR.toLocaleString("en-US")} PKR</td>
                  <td>
                    {signed ? (
                      signed.status
                    ) : a.role === "admin" && ready && a.settings.allowRetentions ? (
                      <button
                        className="quiet"
                        disabled={
                          current.squadCount >= a.settings.maxSquadSize ||
                          a.players.filter((x) => x.isRetained && x.soldToFranchiseId === team).length >=
                            a.settings.maxRetentions ||
                          current.remainingPurse < p.pricePKR
                        }
                        onClick={() => a.retainPsl11SquadPlayer(team, p)}
                      >
                        Retain
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

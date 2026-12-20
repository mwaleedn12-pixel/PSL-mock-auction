"use client";
import { useRef, useState, useEffect } from "react";
import Link from "next/link";
import { useAuction } from "@/context/AuctionContext";
import { parseUploadedDocument } from "@/lib/documentParser";
import { getSupabase } from "@/lib/supabase";
import { INITIAL_PLAYERS } from "@/data/initialPlayers";
import { Player } from "@/types/auction";

export default function ImportPage() {
  const { role, players, setPool, auctionStatus, franchises } = useAuction();
  const [list, setList] = useState<Player[]>([]),
    [append, setAppend] = useState(false),
    [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false),
    [pasted, setPasted] = useState("");
  const cancel = useRef(false);
  useEffect(
    () => () => {
      cancel.current = true;
    },
    [],
  );
  const waiting = players.filter((p) => p.status === "upcoming");
  if (role !== "admin" || auctionStatus !== "Ready")
    return <p>Only the admin can edit the pool before scheduling.</p>;
  async function read(file: File) {
    setStatus("");
    setList([]);
    try {
      const rows = await parseUploadedDocument(
        file,
        players.filter((p) => p.status !== "upcoming"),
      );
      const errors = rows.filter(
        (r) => r.hasErrors || (r.previousTeam && !franchises.some((f) => f.id === r.previousTeam)),
      );
      if (errors.length)
        throw new Error(
          errors.length +
            " invalid rows. Check " +
            errors[0].name +
            " · " +
            (errors[0].errorMessages?.[0] || "unknown previous team code"),
        );
      if (!rows.length) throw new Error("The list is empty.");
      setList(
        rows.map((r) => ({
          id: r.tempId,
          name: r.name,
          basePrice: r.basePrice,
          currentPrice: r.basePrice,
          nationality: r.nationality,
          primaryRole: r.role,
          battingStyle: r.battingStyle,
          bowlingStyle: r.bowlingStyle,
          age: r.age,
          category: r.category,
          isUnder23: r.under23,
          isUncapped: r.uncapped,
          isOverseas: r.isOverseas,
          photoUrl: "",
          status: "upcoming",
          previousFranchiseId:
            r.previousTeam ||
            INITIAL_PLAYERS.find(
              (p) =>
                p.name.toLowerCase() === r.name.toLowerCase() &&
                p.nationality.toLowerCase() === r.nationality.toLowerCase(),
            )?.previousFranchiseId,
        })),
      );
    } catch (err) {
      setStatus((err as Error).message);
    }
  }
  async function save(extract: boolean) {
    const queue = append ? [...waiting, ...list] : list;
    if (new Set(queue.map((p) => p.name.toLowerCase())).size !== queue.length)
      return setStatus("Duplicate name in the queue. Remove it or choose Replace.");
    if (!extract) {
      setPool(queue);
      setList([]);
      setStatus(queue.length + " players queued.");
      return;
    }
    const client = getSupabase();
    if (!client)
      return setStatus(
        "Profile lookup needs a connected Supabase admin account. You can import without profiles in the demo.",
      );
    setBusy(true);
    cancel.current = false;
    const updated = [...queue];
    let found = 0;
    try {
      for (let i = 0; i < list.length && !cancel.current; i++) {
        const p = list[i];
        setStatus("Checking " + (i + 1) + " / " + list.length + " · " + p.name);
        const {
          data: { session },
        } = await client.auth.getSession();
        const res = await fetch("/api/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + session?.access_token },
          body: JSON.stringify({ name: p.name, country: p.nationality }),
        });
        const profile = await res.json();
        if (!res.ok) throw new Error(profile?.error || "Lookup interrupted.");
        if (profile) {
          updated[queue.length - list.length + i] = { ...p, ...profile };
          found++;
        }
        if (i + 1 < list.length) await new Promise((resolve) => setTimeout(resolve, 400));
      }
      if (cancel.current) return;
      setPool(updated);
      setList([]);
      setStatus(
        found +
          " profiles matched. " +
          (list.length - found) +
          " unavailable. " +
          queue.length +
          " players queued.",
      );
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="desk max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <h1>Player import</h1>
        <Link className="quiet" href="/admin">
          Back to admin
        </Link>
      </div>
      <fieldset disabled={busy} className="panel space-y-4">
        <h2>Upload or paste a player list</h2>
        <p>
          CSV, Excel or JSON · Include name and base price in PKR. Use nationality for profile checks.
          Defaults are Pakistan, Batter and Gold. Set U23 and Uncapped to yes when both apply.
        </p>
        <p className="muted">
          Previous team codes for RTM · {franchises.map((f) => f.id.toUpperCase()).join(", ")}
        </p>
        <input
          type="file"
          className="field"
          accept=".csv,.xlsx,.xls,.json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void read(f);
            e.target.value = "";
          }}
        />
        <textarea
          className="field"
          rows={4}
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
          placeholder={
            "Name,Role,Nationality,BasePrice,Category,U23,Uncapped,PreviousTeam\nBabar Azam,Batter,Pakistan,6000000,Platinum,No,No,PZ"
          }
        />
        <button
          className="quiet"
          disabled={!pasted}
          onClick={() => read(new File([pasted], "players.csv"))}
        >
          Review pasted CSV
        </button>{" "}
        <button
          className="quiet"
          onClick={() => {
            setList(waiting);
            setAppend(false);
            setStatus("");
          }}
        >
          Check current pool ({waiting.length})
        </button>
      </fieldset>
      {list.length > 0 && (
        <fieldset disabled={busy} className="panel space-y-4">
          <h2>Fetch T20 stats and profile photos for {list.length} players?</h2>
          <p>
            {list
              .slice(0, 5)
              .map((x) => x.name)
              .join(", ")}
            {list.length > 5 ? " …" : ""}
          </p>
          <p className="muted">
            Yes looks up public IPL.com profiles by name and checks country. Missing values stay blank. Keep
            this page open until the queue is saved.
          </p>
          <select
            className="field"
            value={append ? "append" : "replace"}
            onChange={(e) => setAppend(e.target.value === "append")}
          >
            <option value="replace">Replace upcoming players · keep retentions</option>
            <option value="append">Add to existing queue</option>
          </select>
          <button className="action" onClick={() => save(true)}>
            Yes, fetch and import
          </button>{" "}
          <button className="quiet" onClick={() => save(false)}>
            Import without lookup
          </button>
        </fieldset>
      )}
      {status && (
        <div className="panel" role="status">
          {status}{" "}
          {busy ? (
            <button
              className="quiet"
              onClick={() => {
                cancel.current = true;
                setStatus("Cancelled before saving.");
              }}
            >
              Cancel
            </button>
          ) : (
            <Link href="/players" className="underline">
              Review players
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

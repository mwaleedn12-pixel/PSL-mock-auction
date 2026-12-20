"use client";
import { useState } from "react";
import Link from "next/link";
import { useAuction } from "@/context/AuctionContext";
export function RoomControls() {
  const {
    role,
    auctionStatus: start,
    settings,
    startAuction,
    pauseAuction,
    resumeAuction,
    schedule,
    cancelSchedule,
    finalizePlayer,
    rtmState,
    players,
  } = useAuction();
  const [date, setDate] = useState("");
  if (role !== "admin") return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {start === "Ready" && (
        <>
          <input
            className="field !w-auto max-w-full"
            type="datetime-local"
            aria-label="Scheduled start in local time"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <button
            className="action"
            disabled={!players.some((p) => p.status === "upcoming")}
            onClick={() => (date ? schedule(new Date(date).toISOString()) : startAuction())}
          >
            {date ? "Schedule start" : "Start now"}
          </button>
        </>
      )}
      {start === "Scheduled" && (
        <>
          <span>{new Date(settings.scheduledStartTime!).toLocaleString()}</span>
          <button className="quiet" onClick={cancelSchedule}>
            Cancel schedule
          </button>
        </>
      )}
      {start === "Live" && !rtmState && (
        <>
          <button className="quiet" onClick={pauseAuction}>
            Pause
          </button>
          <button className="action" onClick={() => finalizePlayer()}>
            Close bidding
          </button>
        </>
      )}
      {start === "Paused" && (
        <button className="action" onClick={resumeAuction}>
          Resume
        </button>
      )}
      {start === "Completed" && (
        <Link href="/admin" className="action">
          Review unsold players
        </Link>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

// Only a mounted auction room counts. Multiple tabs for one franchise count once.
export function useRoomPresence(auction: string, team?: string) {
  const [present, setPresent] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const db = getSupabase();
    if (!auction || !db) return;
    let stopped = false;
    let channel: ReturnType<typeof db.channel> | undefined;
    function connect() {
      if (stopped || channel || !db) return;
      const room = db.channel("hd-lobby:" + auction);
      channel = room;
      room
        .on("presence", { event: "sync" }, () => {
          if (room !== channel) return;
          const online = Object.values(room.presenceState<{ team: string }>())
            .flat()
            .map((v) => v.team)
            .filter(Boolean);
          setPresent(new Set(online));
        })
        .subscribe((status) => {
          if (room !== channel) return;
          if (status === "SUBSCRIBED") {
            if (team) void room.track({ team });
          } else setPresent(new Set());
        });
    }
    function leave() {
      const current = channel;
      channel = undefined;
      if (current && db) void db.removeChannel(current);
    }
    connect();
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", connect);
    return () => {
      stopped = true;
      leave();
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", connect);
    };
  }, [auction, team]);
  return present;
}

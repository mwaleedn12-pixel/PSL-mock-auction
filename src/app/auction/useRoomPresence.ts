import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

// Only a mounted auction room counts. Multiple tabs for one franchise count once.
export function useRoomPresence(auction: string, team?: string) {
  const [people, setPeople] = useState(0);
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
          const sessions = Object.values(
            room.presenceState<{ team?: string }>(),
          ).flat();
          setPeople(sessions.length);
          const online = sessions
            .map((v) => v.team)
            .filter((id): id is string => !!id);
          setPresent(new Set(online));
        })
        .subscribe((status) => {
          if (room !== channel) return;
          if (status === "SUBSCRIBED") {
            void room.track({ team: team || "" });
          } else {
            setPresent(new Set());
            setPeople(0);
          }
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
  return { present, people };
}

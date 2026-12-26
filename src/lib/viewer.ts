import type { AuctionSettings } from "@/types/auction";

type Room = Pick<AuctionSettings, "id" | "roomCode" | "deleted">;

export function viewerLink(room: Room, origin: string, isolated = false) {
  return origin + "/auction?" + new URLSearchParams({ role: "spectator", auction: room.id, ...(isolated ? { rooms:"1" } : {}) });
}

export function matchesViewerLink(input: string, room: Room, origin: string) {
  if (room.deleted || !room.id) return false;
  try {
    const url = new URL(input);
    return url.origin === origin && url.pathname.replace(/\/$/, "") === "/auction" &&
      url.searchParams.get("role") === "spectator" &&
      url.searchParams.get("auction") === room.id;
  } catch {
    return false;
  }
}

export function matchesViewerInvite(input: string, room: Room, origin: string) {
  const code = (value: string) => value.trim().replace(/[\s-]/g,"").toUpperCase();
  return !room.deleted && !!room.id && (
    (!!room.roomCode && !!code(input) && code(input) === code(room.roomCode)) ||
    matchesViewerLink(input, room, origin)
  );
}

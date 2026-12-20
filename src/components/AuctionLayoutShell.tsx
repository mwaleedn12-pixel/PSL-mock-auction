"use client";
import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuction } from "@/context/AuctionContext";
import { Navbar } from "./Navbar";
import { Access } from "./Access";

function ViewerGate({ children }: { children: React.ReactNode }) {
  const { settings } = useAuction();
  const [checked, setChecked] = useState<{ code: string; allowed: boolean; invalid: boolean }>();
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const direct = q.has("room") || q.has("role");
    const code = direct ? q.get("room") : sessionStorage.getItem("psl.viewer");
    const allowed = !!code && code === settings.roomCode;
    if (allowed) sessionStorage.setItem("psl.viewer", code);
    else sessionStorage.removeItem("psl.viewer");
    setChecked({ code: settings.roomCode, allowed, invalid: direct && !allowed });
  }, [settings.roomCode]);
  if (!checked || checked.code !== settings.roomCode) return null;
  if (checked.allowed) return <>{children}</>;
  return (
    <>
      <Navbar entry />
      <main className="px-4">
        {checked.invalid && (
          <p className="form-feedback max-w-md mx-auto mt-5" role="alert">
            This viewer link is invalid. Enter the current code.
          </p>
        )}
        <Access viewer />
      </main>
    </>
  );
}

export function AuctionLayoutShell({ children }: { children: React.ReactNode }) {
  const { themeMode, role, authenticatedFranchiseId } = useAuction();
  const path = usePathname();
  const entry =
    ["/join", "/watch", "/reset-password"].includes(path) || (path === "/admin" && role !== "admin");
  const restricted =
    (path === "/import" && role !== "admin") || (path === "/trade" && role === "spectator");
  const content = (
    <>
      <Navbar entry={entry} />
      <main
        key={role + authenticatedFranchiseId}
        className={
          "max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 " +
          (["/squads", "/analytics", "/reports", "/trade", "/franchise", "/reset-password"].includes(path)
            ? "room-content"
            : "")
        }
      >
        {restricted ? (
          <div className="panel text-center">
            <h1>Access restricted</h1>
            <a className="text-link" href="/auction">
              Back to auction
            </a>
          </div>
        ) : (
          children
        )}
      </main>
    </>
  );
  return (
    <div className="platform" data-theme={themeMode === "broadcast_dark" ? "dark" : "light"}>
      {path === "/" ? (
        children
      ) : entry || role !== "spectator" ? (
        content
      ) : (
        <ViewerGate>{content}</ViewerGate>
      )}
    </div>
  );
}

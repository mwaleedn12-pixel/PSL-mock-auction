"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuction } from "@/context/AuctionContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { LogOut, Radio, Moon, Sun, Gavel } from "lucide-react";

export function Brand() {
  return (
    <Link href="/" aria-label="PSL Auction home" className="brand">
      <i>
        <Gavel size={22} strokeWidth={2.6} />
      </i>
      PSL<span>Auction</span>
    </Link>
  );
}
export function ThemeSwitch() {
  const { themeMode, toggleThemeMode } = useAuction();
  const dark = themeMode === "broadcast_dark";
  const label = dark ? "Light theme" : "Dark theme";
  return (
    <button
      type="button"
      className="theme-switch"
      aria-label={label}
      title={label}
      onClick={toggleThemeMode}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
export function Navbar({ entry = false }: { entry?: boolean }) {
  const { role, activeFranchise, logoutToSpectator, isCloudConnected } = useAuction();
  const path = usePathname(),
    router = useRouter();
  const links = [
    ["auction", "Auction"],
    ["players", "Players"],
    ["squads", "Squads"],
    ["franchise", "Teams"],
    ["analytics", "Analytics"],
    ["reports", "Reports"],
  ];
  if (role !== "spectator") links.push(["trade", "Trades"]);
  if (role === "admin") links.unshift(["admin", "Control room"]);
  return (
    <header className="room-nav">
      <div className="max-w-7xl px-4 sm:px-6 lg:px-8 mx-auto flex items-center gap-x-3 flex-wrap py-3">
        <Brand />
        {!entry && (
          <nav className="order-last xl:order-none">
            {links.map(([url, label]) => (
              <Link
                key={url}
                href={"/" + url}
                aria-current={path === "/" + url ? "page" : undefined}
                prefetch={false}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-3 ml-auto text-sm">
          {!entry && (
            <span className="hidden lg:flex items-center gap-2 muted">
              <Radio size={15} />
              {!isSupabaseConfigured() ? "Local demo" : isCloudConnected ? "Connected" : "Syncing"}
            </span>
          )}
          {(!entry || role !== "spectator") && (
            <b>{activeFranchise?.shortName || (role === "admin" ? "Admin" : "Viewer")}</b>
          )}
          <ThemeSwitch />
          {(!entry || role !== "spectator") && (
            <button
              className="p-2"
              aria-label={
                role === "admin" ? "Sign out" : role === "team_owner" ? "Back home" : "Leave room"
              }
              title={role === "admin" ? "Sign out" : role === "team_owner" ? "Back home" : "Leave room"}
              onClick={() => {
                if (role === "team_owner") {
                  router.push("/");
                  return;
                }
                sessionStorage.removeItem("psl.viewer");
                logoutToSpectator();
                router.push("/");
              }}
            >
              <LogOut size={18} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

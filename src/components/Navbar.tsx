"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuction } from "@/context/AuctionContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { LogOut, Radio } from "lucide-react";

export function Brand() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2 shrink-0 font-black tracking-tight text-xl text-white"
    >
      <svg width="35" height="35" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="19" fill="#c5fa55" />
        <path
          d="M7 5Q9 31 36 32M4 9Q6 35 32 35"
          fill="none"
          stroke="#082d30"
          strokeWidth="2"
          strokeDasharray="3 2"
        />
      </svg>
      PSL <span className="text-[#c5fa55]">Auction</span>
    </Link>
  );
}
export function Navbar() {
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
    <header className="bg-[#082a30] text-white">
      <div className="max-w-7xl px-4 sm:px-6 lg:px-8 mx-auto flex items-center gap-x-5 flex-wrap py-3">
        <Brand />
        <nav className="flex order-last xl:order-none overflow-auto mt-3 xl:mt-0 no-scrollbar max-w-full">
          {links.map(([url, label]) => (
            <Link
              key={url}
              href={"/" + url}
              className={
                "shrink-0 rounded-lg px-3 py-2 text-sm font-semibold " +
                (path === "/" + url ? "bg-white/15 text-[#c5fa55]" : "text-slate-200 hover:bg-white/10")
              }
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 ml-auto text-sm">
          <span className="hidden sm:flex gap-1.5 items-center text-xs text-teal-100">
            <Radio size={15} />
            {!isSupabaseConfigured() ? "Local demo" : isCloudConnected ? "Connected" : "Syncing"}
          </span>
          <b>{activeFranchise?.shortName || (role === "admin" ? "Admin" : "Viewer")}</b>
          <button
            title={role === "spectator" ? "Go home" : "Sign out"}
            onClick={() => {
              logoutToSpectator();
              router.push("/");
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </header>
  );
}

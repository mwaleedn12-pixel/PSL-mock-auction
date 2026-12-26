"use client";

import Link from "next/link";
import React from "react";
import { usePathname } from "next/navigation";
import { useAuction } from "@/context/AuctionContext";
import { stadiumSurface } from "@/lib/stadiumSurface";
import { Navbar } from "./Navbar";

// Next can replace the initial head on a redirect. Chrome keeps the old zoom
// once painted, so briefly supply a fitted scale, then let rotation fit natively.
function useDesktopViewport() {
  React.useEffect(() => {
    window.dispatchEvent(new Event("hd-viewport-ready"));
    const base = "width=1280, user-scalable=yes";
    let frame = 0;
    let attempts = 0;
    let fitting = false;
    let touched = false;
    const onTouch = () => { touched = true; };
    const tags = () => document.querySelectorAll<HTMLMetaElement>('meta[name="viewport"]');
    const normalize = () => tags().forEach(tag => {
      if (tag.content !== base) tag.content = base;
    });
    const fit = () => {
      if (fitting) return;
      const view = window.visualViewport;
      if (!touched && attempts < 3 && view && view.width > 0 && view.width < 1278 && navigator.maxTouchPoints > 0) {
        attempts++;
        fitting = true;
        const scale = view.width * view.scale / 1280;
        tags().forEach(tag => { tag.content = base + ", initial-scale=" + scale; });
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            normalize();
            fitting = false;
          });
        });
      } else normalize();
    };
    const observer = new MutationObserver(fit);
    observer.observe(document.head, {childList:true, subtree:true, attributes:true, attributeFilter:["content"]});
    window.addEventListener("touchstart", onTouch, { passive:true, once:true });
    fit();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("touchstart", onTouch);
      normalize();
    };
  }, []);
}

export const AuctionLayoutShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useDesktopViewport();
  const { role, activeFranchise, themeMode, authIssue, logoutToSpectator } = useAuction();
  const pathname = usePathname();
  const isDark = themeMode === "broadcast_dark";

  // Landing page gets fullscreen treatment — no navbar/footer
  const isLandingPage = pathname === "/" || pathname === "/admin" || pathname === "/auction" || pathname === "/join" || pathname === "/account" || pathname === "/reset-password";

  if(authIssue && pathname!=="/reset-password")return <main className="min-h-screen bg-slate-950 text-white grid place-items-center">
    <div role="alert" className="p-8 rounded-2xl bg-slate-900">{authIssue}
    <div className="flex gap-6 mt-5"><button onClick={()=>location.reload()}>Retry</button>
    <button onClick={logoutToSpectator}>Sign out</button></div></div></main>;

  if (isLandingPage) {
    return <>{children}</>;
  }

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-300 selection:bg-emerald-500 selection:text-white ${
        isDark ? "bg-[#070b14] text-slate-100" : "bg-slate-50 text-slate-900"
      }`}
      style={{
        ...stadiumSurface(role === "team_owner" ? activeFranchise : undefined),
      }}
    >
      <Navbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5">
        <Link className="mb-4 inline-flex items-center gap-2 rounded-xl border border-current/20 px-4 py-2 text-sm font-semibold hover:bg-sky-400/15" href={role==="admin"?"/admin":role==="team_owner"?"/auction#squad":"/auction?role=spectator"}>
          ← Back to {role==="spectator"?"viewer access":"dashboard"}
        </Link>
        {children}
      </main>
      <footer
        className={`border-t py-4 text-center text-xs shadow-inner transition-colors ${
          isDark ? "border-slate-800/80 bg-slate-950/80 text-slate-400" : "border-slate-200 bg-white text-slate-500"
        }`}
      >
        <p className={`font-bold ${isDark ? "text-slate-300" : "text-slate-700"}`}>
          HBL PSL 12 Live Mock Auction Arena
        </p>
        <p className={`text-[11px] mt-0.5 ${isDark ? "text-slate-500" : "text-slate-400"}`}>
          Live Real-Time Multi-Device Virtual Player Auction &amp; Franchise Squad Management
        </p>
      </footer>
    </div>
  );
};

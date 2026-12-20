"use client";
import { Player } from "@/types/auction";
import { formatPKR } from "@/lib/rules";
import { Career, Portrait } from "./PlayerProfile";
export function PlayerDetailModal({ player: p, onClose }: { player: Player | null; onClose: () => void }) {
  if (!p) return null;
  return (
    <div className="desk fixed inset-0 z-50 bg-slate-950/60 grid place-items-center p-4" onClick={onClose}>
      <section
        role="dialog"
        aria-label={p.name}
        className="panel max-w-xl w-full space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="quiet float-right" onClick={onClose}>
          Close
        </button>
        <Portrait player={p} size={78} />
        <h2>{p.name}</h2>
        <p>
          {p.primaryRole} · {p.nationality} · {p.category} · {formatPKR(p.soldPrice ?? p.basePrice)}
        </p>
        <Career player={p} />
      </section>
    </div>
  );
}

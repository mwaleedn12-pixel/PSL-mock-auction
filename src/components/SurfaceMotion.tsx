"use client";
import { useEffect, useRef } from "react";
export function SurfaceMotion() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const light = ref.current!,
      root = light.closest<HTMLElement>(".hd")!;
    let frame = 0,
      block: HTMLElement | null = null;
    const clear = () => {
      cancelAnimationFrame(frame);
      light.hidden = true;
      block?.removeAttribute("data-lit");
      block = null;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || root.dataset.motion !== "on") {
        clear();
        return;
      }
      const target = e.target as Element;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const x = e.clientX,
          y = e.clientY;
        light.hidden = false;
        light.style.transform = "translate3d(" + x + "px," + y + "px,0)";
        const next = target.closest<HTMLElement>(
          "article,.ad-btn,.ad-auction,.ad-team,.ad-player,.ad-tabs button,.ad-menu a,.ad-menu button,.ad-amount,.ad-step,.ad-preset,.ad-banner,.ad-dialog,.hd-cta,.hd-email,.hd-card,.ad-switch button,.ad-rule,.ad-task,.ad-row,.ad-inset,.ad-history,.ad-choices button,.ad-empty,.pitch-center,.hd-catalogue-filters button,.hd-owner-bar,.ad-pick,.room-filters button,.ad-sign,.ad-field,.hd-field>div,.hd-secret,.hd-plate,.hd-crests button,.hd-standing,.hd-reviews article",
        );
        if (block !== next) {
          block?.removeAttribute("data-lit");
          block = next;
        }
        if (!block) return;
        const r = block.getBoundingClientRect();
        block.style.setProperty("--px", x - r.left + "px");
        block.style.setProperty("--py", y - r.top + "px");
        block.dataset.lit = "";
      });
    };
    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerleave", clear);
    window.addEventListener("blur", clear);
    return () => {
      clear();
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", clear);
      window.removeEventListener("blur", clear);
    };
  }, []);
  return <div className="hd-cursor" hidden aria-hidden ref={ref} />;
}

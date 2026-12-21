import { useEffect, useRef, type ReactNode } from "react";

// Let CSS handle the artwork loops. Only run the tilt spring while the pointer is moving or settling.
export function Tilt({ children, room = false }: { children: ReactNode; room?: boolean }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outer = box.current!;
    const layer = outer.firstElementChild as HTMLElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let x = 0, y = 0, dx = 0, dy = 0, targetX = 0, targetY = 0;
    let frame = 0, last = 0;

    function draw(time: number) {
      const dt = Math.min((time - last) / 1000, 0.033);
      last = time;
      dx += (80 * (targetX - x) - 20 * dx) * dt;
      dy += (80 * (targetY - y) - 20 * dy) * dt;
      x += dx * dt;
      y += dy * dt;
      if (Math.abs(targetX - x) + Math.abs(targetY - y) + Math.abs(dx) + Math.abs(dy) < 0.01) {
        x = targetX;
        y = targetY;
        dx = dy = frame = 0;
      } else {
        frame = requestAnimationFrame(draw);
      }
      layer.style.transform = "rotateX(" + x + "deg) rotateY(" + y + "deg)";
    }

    function aim(pitch: number, yaw: number) {
      if (room) {
        layer.style.transform = "rotateX(" + pitch + "deg) rotateY(" + yaw + "deg)";
        return;
      }
      targetX = pitch;
      targetY = yaw;
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse" || reduced.matches || outer.closest('[data-motion="off"]')) return;
      const bounds = outer.getBoundingClientRect();
      aim((0.5 - (event.clientY - bounds.top) / bounds.height) * (room ? 6 : 20),
        ((event.clientX - bounds.left) / bounds.width - 0.5) * (room ? 8 : 24));
    }

    const reset = () => aim(0, 0);
    outer.addEventListener("pointermove", move);
    outer.addEventListener("pointerleave", reset);
    outer.addEventListener("pointercancel", reset);
    return () => {
      cancelAnimationFrame(frame);
      outer.removeEventListener("pointermove", move);
      outer.removeEventListener("pointerleave", reset);
      outer.removeEventListener("pointercancel", reset);
    };
  }, [room]);

  return (
    <div ref={box} className={room ? "hd-preview" : "hd-arena"}>
      <div className="hd-tilt">{children}</div>
    </div>
  );
}

export function useReveals() {
  const container = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = container.current;
    if (!root || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("hd-in");
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -60px" });
    root.querySelectorAll<HTMLElement>("[data-reveal]").forEach((item) => {
      item.style.setProperty("--delay", item.dataset.reveal + "ms");
      observer.observe(item);
    });
    root.classList.add("hd-observed");
    return () => observer.disconnect();
  }, []);
  return container;
}

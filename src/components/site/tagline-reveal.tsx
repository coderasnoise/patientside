"use client";

import { useEffect, useRef } from "react";

// Large statement whose words go from muted to full ink one at a time in reading order as the block scrolls
// through the viewport. One scroll listener, throttled through requestAnimationFrame. Reduced motion shows the final
// state at once.
export function TaglineReveal({ lines, className }: { lines: string[]; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const words = Array.from(root.querySelectorAll<HTMLElement>("[data-word]"));
    const setAll = () => words.forEach((w) => (w.dataset.on = "true"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setAll();
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      const rect = root.getBoundingClientRect();
      // 0 when the block's top reaches 85% of the viewport, 1 when its bottom reaches 50%.
      const progress = Math.min(1, Math.max(0, (vh * 0.85 - rect.top) / (rect.height + vh * 0.35)));
      const count = Math.ceil(progress * words.length);
      for (let i = 0; i < count; i++) words[i].dataset.on = "true";
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <p ref={ref} className={className}>
      {lines.map((line, i) => (
        <span key={i} className="block">
          {line.split(" ").map((word, j) => (
            <span key={j}>
              <span data-word="" className="tagline-word text-blue-900/30 data-[on=true]:text-blue-900">
                {word}
              </span>{" "}
            </span>
          ))}
        </span>
      ))}
    </p>
  );
}

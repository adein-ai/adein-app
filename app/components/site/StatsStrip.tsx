"use client";

import { useEffect, useRef, useState } from "react";
import { STATS } from "./site-data";

/**
 * Four-up stat grid. Numbers count up once, when the strip first scrolls to
 * within 85% of the viewport height — matching the design's _countStats().
 *
 * The final values are server-rendered as text so crawlers (and anyone with JS
 * off) see the real numbers rather than zeros.
 */
export function StatsStrip() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [values, setValues] = useState<string[] | null>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    let fired = false;
    const frames: number[] = [];

    const run = () => {
      if (fired) return;
      fired = true;
      STATS.forEach((stat, i) => {
        const isFloat = String(stat.target).includes(".");
        const start = performance.now();
        const dur = 1400 + i * 120;
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / dur);
          const e = 1 - Math.pow(1 - t, 3);
          const v = stat.target * e;
          setValues((prev) => {
            const next = prev
              ? [...prev]
              : STATS.map(() => "0");
            next[i] = (isFloat ? v.toFixed(1) : Math.round(v).toString()) + stat.suffix;
            return next;
          });
          if (t < 1) frames.push(requestAnimationFrame(tick));
        };
        frames.push(requestAnimationFrame(tick));
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          run();
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      frames.forEach(cancelAnimationFrame);
    };
  }, []);

  return (
    <div className="site-stats" id="metrics" ref={rootRef}>
      {STATS.map((stat, i) => (
        <div className="site-stat" key={stat.num}>
          <strong>{values ? values[i] : `${stat.target}${stat.suffix}`}</strong>
          <span className="site-stat-label">{stat.label}</span>
          <small className="site-stat-num site-mono">{stat.num}</small>
        </div>
      ))}
    </div>
  );
}

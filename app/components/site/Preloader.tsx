"use client";

import { useEffect, useRef } from "react";

/**
 * Entry preloader: 120 radial light streaks on a 2D canvas plus a 2.4s
 * cubic-eased progress readout, then fades out.
 *
 * Ported from the design source. It is purely decorative and sits above the
 * page, so it is marked aria-hidden and self-dismisses even if the canvas
 * context is unavailable.
 */
export function Preloader() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const barRef = useRef<HTMLElement | null>(null);
  const textRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const bar = barRef.current;
    const text = textRef.current;
    if (!root || !bar || !text) return;

    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const dismiss = () => {
      root.dataset.done = "true";
    };

    // Play once per browsing session — a returning navigation within the same
    // tab shouldn't pay the 2.4s intro again.
    let seen = false;
    try {
      seen = sessionStorage.getItem("cleraeo-preloader") === "1";
      sessionStorage.setItem("cleraeo-preloader", "1");
    } catch {
      // storage unavailable — fall through and just play it
    }

    if (reduced || seen) {
      dismiss();
      return;
    }

    let raf = 0;
    const start = performance.now();
    const dur = 2400;
    const ctx = canvas?.getContext("2d") ?? null;

    // requestAnimationFrame is throttled (or paused entirely) in background
    // tabs, so the progress loop alone can leave the overlay covering the page.
    // This wall-clock timer guarantees dismissal regardless of tick rate.
    const failsafe = setTimeout(() => {
      cancelAnimationFrame(raf);
      bar.style.width = "100%";
      text.textContent = "100%";
      dismiss();
    }, dur + 400);

    const draw = (now: number) => {
      if (canvas && ctx) {
        const d = Math.min(window.devicePixelRatio, 2);
        const w = window.innerWidth;
        const h = window.innerHeight;
        if (canvas.width !== w * d || canvas.height !== h * d) {
          canvas.width = w * d;
          canvas.height = h * d;
          canvas.style.width = `${w}px`;
          canvas.style.height = `${h}px`;
        }
        ctx.setTransform(d, 0, 0, d, 0, 0);
        ctx.clearRect(0, 0, w, h);
        for (let i = 0; i < 120; i++) {
          const seed = (i * 97.13) % 1;
          const p = (now * 0.00045 + seed) % 1;
          const sx = w * (0.5 + (seed - 0.5) * p * 2.4);
          const sy = h * (0.5 + (((i * 43) % 101) / 101 - 0.5) * p * 2.1);
          ctx.strokeStyle = `rgba(250,250,251,${p * 0.7})`;
          ctx.lineWidth = 0.3 + p * 1.7;
          ctx.beginPath();
          ctx.moveTo(w / 2 + (sx - w / 2) * 0.8, h / 2 + (sy - h / 2) * 0.8);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        }
      }

      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      const pct = Math.round(eased * 100);
      bar.style.width = `${pct}%`;
      text.textContent = `${String(pct).padStart(3, "0")}%`;

      if (t < 1) {
        raf = requestAnimationFrame(draw);
      } else {
        clearTimeout(failsafe);
        dismiss();
      }
    };

    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(failsafe);
    };
  }, []);

  return (
    <div ref={rootRef} className="site-preloader" aria-hidden>
      <canvas ref={canvasRef} className="site-preloader-canvas" />
      <div className="site-preloader-version site-mono">
        CLERAEO · MOTION LAYER v0.9
      </div>
      <div className="site-preloader-foot">
        <div className="site-preloader-row site-mono">
          <span>INITIALIZING ENVIRONMENT</span>
          <b ref={textRef}>000%</b>
        </div>
        <div className="site-preloader-track">
          <i ref={barRef} className="site-preloader-fill" />
        </div>
      </div>
    </div>
  );
}

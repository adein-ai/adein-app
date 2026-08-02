"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Preloader } from "./Preloader";

// ssr:false is only legal inside a client component, hence this wrapper.
const ParticleStage = dynamic(
  () => import("./ParticleStage").then((m) => m.ParticleStage),
  { ssr: false },
);

/**
 * Mounts the fixed background: two blurred colour blobs (cheap, immediate) and
 * the WebGL particle field (deferred).
 *
 * The particle field is held back until the browser is idle so shader
 * compilation and the 90k-point geometry upload don't compete with the hero
 * text for the main thread — the H1 needs to be the LCP element, not the canvas.
 * It is also skipped entirely on narrow viewports, where the cost is highest and
 * the effect is least visible.
 */
export function StageMount() {
  const [showParticles, setShowParticles] = useState(false);

  useEffect(() => {
    type IdleWindow = Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const w = window as IdleWindow;

    let idleHandle: number | undefined;
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

    const clearPending = () => {
      if (idleHandle !== undefined && typeof w.cancelIdleCallback === "function") {
        w.cancelIdleCallback(idleHandle);
        idleHandle = undefined;
      }
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
        timeoutHandle = undefined;
      }
    };

    // Narrow viewports skip the particle field entirely: it is the most
    // expensive thing on the page and the least visible there.
    const narrow = window.matchMedia("(max-width: 900px)");

    const sync = () => {
      clearPending();
      if (narrow.matches) {
        setShowParticles(false);
        return;
      }
      // Wait for idle so shader compilation and the 90k-point upload don't
      // compete with the hero text for the main thread.
      if (typeof w.requestIdleCallback === "function") {
        idleHandle = w.requestIdleCallback(() => setShowParticles(true), {
          timeout: 2000,
        });
      } else {
        timeoutHandle = setTimeout(() => setShowParticles(true), 600);
      }
    };

    sync();
    // Re-evaluate on resize/rotate — a mount-time-only check would strand
    // anyone who loads narrow and then widens the window.
    narrow.addEventListener("change", sync);

    return () => {
      narrow.removeEventListener("change", sync);
      clearPending();
    };
  }, []);

  return (
    <>
      <Preloader />
      <div className="site-stage" aria-hidden>
        <div className="site-stage-glow-a" />
        <div className="site-stage-glow-b" />
        {showParticles ? <ParticleStage /> : null}
      </div>
    </>
  );
}

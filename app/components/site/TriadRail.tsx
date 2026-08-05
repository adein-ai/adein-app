"use client";

import { useEffect, useState } from "react";

/**
 * Fixed left-edge rail that walks FIND IT → FIX IT → PROVE IT as the three dark
 * motion sections scroll past, so the orb→galaxy→brain morph carries the pitch
 * instead of being decoration.
 *
 * Zone maths mirror ParticleStage: morph runs 0..2 across the first three
 * viewport heights. The rail fades out once the light content stage arrives.
 */
const STEPS = ["FIND IT", "FIX IT", "PROVE IT"];

export function TriadRail() {
  const [zone, setZone] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(max-width: 900px)").matches) return;

    const onScroll = () => {
      const vh = window.innerHeight;
      const y = window.scrollY || 0;
      setZone(Math.max(0, Math.min(2, Math.round(y / vh))));
      // live only across the three dark sections
      setVisible(y > vh * 0.35 && y < vh * 2.75);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="site-triad-rail" data-visible={visible ? "true" : "false"} aria-hidden>
      {STEPS.map((step, i) => (
        <div
          key={step}
          className="site-triad-step site-mono"
          data-state={i === zone ? "active" : i < zone ? "done" : "idle"}
        >
          <span className="site-triad-dot" />
          {step}
        </div>
      ))}
    </div>
  );
}

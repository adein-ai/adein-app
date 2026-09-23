"use client";

import { useEffect } from "react";
import { OrbitMark } from "@/app/components/OrbitMark";

export type LaunchScreenState = "launch" | "leaving" | "hidden";

interface LaunchScreenProps {
  state: LaunchScreenState;
  /** Fired once, after the mark has spun for a beat, to open the dashboard on Overview. */
  onEnter: () => void;
}

/** Post-login transition: the ClerAEO mark spins briefly, then the dashboard opens on
 *  Overview. There is nothing to pick here, the sidebar already lists every page. */
export function LaunchScreen({ state, onEnter }: LaunchScreenProps) {
  useEffect(() => {
    if (state !== "launch") return;
    const timer = window.setTimeout(onEnter, 1400);
    return () => window.clearTimeout(timer);
  }, [state, onEnter]);

  const isHidden = state === "hidden";
  const isLeaving = state === "leaving";

  return (
    <section
      className={`screen launch-screen launchpad-root${isLeaving ? " leaving" : ""}${isHidden ? " hidden" : ""}`}
      aria-hidden={isHidden}
    >
      <OrbitMark size={110} spin durationSeconds={1.6} />
      <p className="lp-agent-soon">Cler Agent — coming soon</p>
    </section>
  );
}

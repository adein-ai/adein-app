"use client";

import { useEffect, useRef } from "react";
import { ComingSoon } from "./ComingSoon";

export function LandingStage() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const timer = setTimeout(() => {
      root?.classList.add("revealed");
    }, 1600);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div ref={rootRef} className="landing-page">
      <ComingSoon />
    </div>
  );
}

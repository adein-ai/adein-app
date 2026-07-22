"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

// V1 orbit: 5 concentric rings, one category node per ring.
const ORBIT_NODES: LaunchNode[] = [
  { section: "Overview", icon: "ti-layout-dashboard", a: "-90deg", r: "90px" },
  { section: "Insights", icon: "ti-chart-histogram", a: "-18deg", r: "165px" },
  { section: "Actions", icon: "ti-checkbox", a: "54deg", r: "240px" },
  { section: "Workspace", icon: "ti-building", a: "134deg", r: "315px" },
  { section: "Cler Agent", icon: "ti-sparkles", a: "206deg", r: "390px", soon: true },
];

type LaunchNode = {
  section: string;
  icon: string;
  a: string;
  r: string;
  soon?: boolean;
};

interface OrbitNodeProps {
  node: LaunchNode;
  onSelect: (section: string) => void;
  delayIndex: number;
}

function OrbitNode({ node, onSelect, delayIndex }: OrbitNodeProps) {
  const [flying, setFlying] = useState(false);

  function handleClick() {
    if (node.soon) return;
    setFlying(true);
    onSelect(node.section);
    setTimeout(() => setFlying(false), 700);
  }

  return (
    <div className="node" style={{ "--a": node.a, "--r": node.r } as CSSProperties}>
      <span className="node-spin">
        <button
          type="button"
          className={`opt${flying ? " active-fly" : ""}${node.soon ? " opt-soon" : ""}`}
          onClick={handleClick}
          disabled={node.soon}
          style={{ animationDelay: `${0.15 + delayIndex * 0.06}s` }}
          aria-label={node.soon ? `${node.section} — coming soon` : `Open ${node.section}`}
        >
          <div className="opt-chip">
            <i className={`ti ${node.icon}`} aria-hidden="true" />
          </div>
          <div className="opt-label">{node.section}</div>
          {node.soon ? <div className="opt-grp">Soon</div> : null}
        </button>
      </span>
    </div>
  );
}

export type LaunchScreenState = "launch" | "leaving" | "hidden";

interface LaunchScreenProps {
  state: LaunchScreenState;
  onSelect: (section: string) => void;
  greetingBrand: string;
  workspaceLabel: string;
  accountInitials: string;
}

export function LaunchScreen({
  state,
  onSelect,
  greetingBrand,
  workspaceLabel,
  accountInitials,
}: LaunchScreenProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    function fitStage() {
      if (!stageRef.current) return;
      const pad = 120;
      const scale = Math.min(
        1,
        (window.innerWidth - 40) / 880,
        (window.innerHeight - pad) / 880
      );
      stageRef.current.style.transform = `scale(${scale})`;
    }
    window.addEventListener("resize", fitStage);
    fitStage();
    return () => window.removeEventListener("resize", fitStage);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 50);
    return () => clearTimeout(timer);
  }, []);

  const isHidden = state === "hidden";
  const isLeaving = state === "leaving";

  return (
    <section
      className={`screen launch-screen launchpad-root${isLeaving ? " leaving" : ""}${isHidden ? " hidden" : ""}`}
      aria-hidden={isHidden}
    >
      <div className="lp-top">
        <div className="lp-brand">
          <svg width="30" height="30" viewBox="0 0 100 100" fill="none" aria-hidden="true">
            <circle cx="50" cy="50" r="31" stroke="#FAFAFB" strokeOpacity=".22" strokeWidth="4" />
            <circle cx="50" cy="50" r="12" fill="#21BCA9" />
            <circle cx="50" cy="19" r="6.5" fill="#FAFAFB" />
            <circle cx="77" cy="65" r="6.5" fill="#FAFAFB" opacity=".5" />
            <circle cx="23" cy="65" r="6.5" fill="#FAFAFB" opacity=".5" />
          </svg>
          <span className="wm">Cler<b>AEO</b></span>
        </div>
        <div className="lp-acct">
          <span className="av">{accountInitials}</span>
          {workspaceLabel}
          <span className="chev">▾</span>
        </div>
      </div>

      <div className="stage-wrap">
        <div className={`stage${ready ? " lp-ready" : ""}`} ref={stageRef}>
          <div className="guide" style={{ width: 180, height: 180 }} />
          <div className="guide" style={{ width: 330, height: 330 }} />
          <div className="guide" style={{ width: 480, height: 480 }} />
          <div className="guide" style={{ width: 630, height: 630 }} />
          <div className="guide" style={{ width: 780, height: 780 }} />

          <div className="radar-sweep" />
          <div className="radar-ping r0" />
          <div className="radar-ping r1" />
          <div className="radar-ping r2" />
          <div className="radar-ping r3" />

          <svg className="core-mark" viewBox="0 0 100 100" fill="none" aria-hidden="true">
            <circle className="core-glow" cx="50" cy="50" r="12" />
            <circle className="ring" cx="50" cy="50" r="31" strokeWidth="3" />
            <circle className="core" cx="50" cy="50" r="12" />
            <g className="orbit-g">
              <circle className="sat" cx="50" cy="19" r="6.5" />
              <circle className="sat dim" cx="77" cy="65" r="6.5" />
              <circle className="sat dim" cx="23" cy="65" r="6.5" />
            </g>
          </svg>
          <div className="core-greet">
            <div className="greet">Hello, <b>{greetingBrand}</b></div>
            <div className="greet-sub">Click a category</div>
          </div>

          <div className="orbit r1">
            {ORBIT_NODES.map((node, i) => (
              <OrbitNode key={node.section} node={node} onSelect={onSelect} delayIndex={i} />
            ))}
          </div>
        </div>
      </div>

      <div className="lp-hint">
        Press <kbd>Tab</kbd> to navigate categories
      </div>
    </section>
  );
}

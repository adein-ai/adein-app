"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

const RING1_NODES = [
  { section: "Overview", icon: "ti-layout-dashboard", a: "-90deg", r: "150px" },
  { section: "Agent", icon: "ti-users", a: "30deg", r: "150px" },
  { section: "Tasks", icon: "ti-checkbox", a: "150deg", r: "150px" },
];

const RING2_NODES = [
  { section: "Visibility", icon: "ti-eye", a: "-50deg", r: "240px", grp: "Analytics" },
  { section: "Mentions", icon: "ti-book", a: "30deg", r: "240px", grp: "Analytics" },
  { section: "Sources", icon: "ti-link", a: "120deg", r: "240px", grp: "Analytics" },
  { section: "Traffic", icon: "ti-chart-line", a: "200deg", r: "240px", grp: "Analytics" },
];

const RING3_NODES = [
  { section: "Your Prompts", icon: "ti-message-circle", a: "-72deg", r: "330px", grp: "Prompts" },
  { section: "Prompt Research", icon: "ti-search", a: "-18deg", r: "330px", grp: "Prompts" },
  { section: "Opportunities", icon: "ti-bulb", a: "36deg", r: "330px", grp: "Actions" },
  { section: "Articles", icon: "ti-file-text", a: "90deg", r: "330px", grp: "Actions" },
  { section: "Site Health", icon: "ti-world", a: "144deg", r: "330px", grp: "On-Page" },
  { section: "Issues", icon: "ti-alert-triangle", a: "208deg", r: "330px", grp: "On-Page" },
];

type LaunchNode = {
  section: string;
  icon: string;
  a: string;
  r: string;
  grp?: string;
};

interface OrbitNodeProps {
  node: LaunchNode;
  onSelect: (section: string) => void;
  delayIndex: number;
}

function OrbitNode({ node, onSelect, delayIndex }: OrbitNodeProps) {
  const [flying, setFlying] = useState(false);

  function handleClick() {
    setFlying(true);
    onSelect(node.section);
    setTimeout(() => setFlying(false), 700);
  }

  return (
    <div className="node" style={{ "--a": node.a, "--r": node.r } as CSSProperties}>
      <span className="node-spin">
        <button
          type="button"
          className={`opt${flying ? " active-fly" : ""}`}
          onClick={handleClick}
          style={{ animationDelay: `${0.15 + delayIndex * 0.05}s` }}
          aria-label={`Open ${node.section}`}
        >
          <div className="opt-chip">
            <i className={`ti ${node.icon}`} aria-hidden="true" />
          </div>
          <div className="opt-label">{node.section}</div>
          {node.grp ? <div className="opt-grp">{node.grp}</div> : null}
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
        (window.innerWidth - 40) / 760,
        (window.innerHeight - pad) / 760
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

  let nodeIndex = 0;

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
          <span className="wm">
            Cler<b>AEO</b>
          </span>
        </div>
        <div className="lp-acct">
          <span className="av">{accountInitials}</span>
          {workspaceLabel}
          <span className="chev">▾</span>
        </div>
      </div>

      <div className="stage-wrap">
        <div className={`stage${ready ? " lp-ready" : ""}`} ref={stageRef}>
          <div className="guide" style={{ width: 300, height: 300 }} />
          <div className="guide" style={{ width: 480, height: 480 }} />
          <div className="guide" style={{ width: 660, height: 660 }} />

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
            <div className="greet">
              Hello, <b>{greetingBrand}</b>
            </div>
            <div className="greet-sub">Click any node</div>
          </div>

          <div className="orbit r1">
            {RING1_NODES.map((node) => (
              <OrbitNode
                key={node.section}
                node={node}
                onSelect={onSelect}
                delayIndex={nodeIndex++}
              />
            ))}
          </div>

          <div className="orbit r2">
            {RING2_NODES.map((node) => (
              <OrbitNode
                key={node.section}
                node={node}
                onSelect={onSelect}
                delayIndex={nodeIndex++}
              />
            ))}
          </div>

          <div className="orbit r3">
            {RING3_NODES.map((node) => (
              <OrbitNode
                key={node.section}
                node={node}
                onSelect={onSelect}
                delayIndex={nodeIndex++}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="lp-hint">
        Press <kbd>Tab</kbd> to navigate nodes
      </div>
    </section>
  );
}

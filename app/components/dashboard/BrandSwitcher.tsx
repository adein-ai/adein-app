"use client";

import { useEffect, useRef, useState } from "react";

interface BrandSwitcherProps {
  brandName: string;
  plan: string;
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "CB"
  );
}

export function BrandSwitcher({ brandName, plan }: BrandSwitcherProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const multiBrand = plan === "studio" || plan === "agency";

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const label = brandName || "Your brand";

  return (
    <div className="dash-brandswitch-wrap" ref={ref}>
      <button type="button" className="dash-brandswitch" onClick={() => setOpen((v) => !v)}>
        <span className="dash-brandswitch-avatar">{initials(label)}</span>
        <span className="dash-brandswitch-name">{label}</span>
        <i className="ti ti-chevron-down" aria-hidden="true" />
      </button>
      {open ? (
        <div className="dash-brandswitch-panel">
          <div className="dash-brandswitch-current">
            <span className="dash-brandswitch-avatar">{initials(label)}</span>
            <span className="dash-brandswitch-name">{label}</span>
            <i className="ti ti-check" aria-hidden="true" style={{ marginLeft: "auto", color: "var(--accent)" }} />
          </div>
          <button
            type="button"
            className="dash-brandswitch-add"
            disabled={!multiBrand}
            title={multiBrand ? "Add another brand" : "Available on Studio & Agency"}
          >
            <i className="ti ti-plus" aria-hidden="true" />
            {multiBrand ? "Add brand" : "Add brand, Studio & Agency"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

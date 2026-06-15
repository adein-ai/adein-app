import { OrbitMark } from "./OrbitMark";
import type { CSSProperties } from "react";

interface WordmarkProps {
  size?: number;
  mark?: number;
  gap?: number;
  withMark?: boolean;
  style?: CSSProperties;
}

export function Wordmark({
  size = 20,
  mark = 26,
  gap = 11,
  withMark = true,
  style = {},
}: WordmarkProps) {
  return (
    <div
      style={{ display: "inline-flex", alignItems: "center", gap, ...style }}
    >
      {withMark ? <OrbitMark size={mark} spin={30} glow={false} /> : null}
      <span className="wm" style={{ fontSize: size }}>
        Cler<span className="aeo">AEO</span>
      </span>
    </div>
  );
}

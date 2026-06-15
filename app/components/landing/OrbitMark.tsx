"use client";

import { useId, type CSSProperties } from "react";

interface OrbitMarkProps {
  size?: number;
  spin?: number;
  glow?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function OrbitMark({
  size,
  spin = 26,
  glow = true,
  className,
  style = {},
}: OrbitMarkProps) {
  const rawId = useId().replace(/[:]/g, "");

  return (
    <svg
      {...(size != null ? { width: size, height: size } : {})}
      viewBox="0 0 100 100"
      fill="none"
      className={className}
      style={{ display: "block", overflow: "visible", ...style }}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`nuc-${rawId}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#3FE3CE" />
          <stop offset="55%" stopColor="#21BCA9" />
          <stop offset="100%" stopColor="#138A7E" />
        </radialGradient>
        <filter
          id={`soft-${rawId}`}
          x="-60%"
          y="-60%"
          width="220%"
          height="220%"
        >
          <feGaussianBlur stdDeviation="3.4" />
        </filter>
      </defs>

      {glow ? (
        <circle
          cx="50"
          cy="50"
          r="15"
          fill="#21BCA9"
          opacity="0.35"
          filter={`url(#soft-${rawId})`}
          style={{
            transformBox: "fill-box",
            transformOrigin: "center",
            animation: "cloPulse 3.6s ease-in-out infinite",
          }}
        />
      ) : null}

      <g
        style={{
          transformBox: "fill-box",
          transformOrigin: "center",
          animation: `cloSpin ${spin}s linear infinite`,
        }}
      >
        <circle
          cx="50"
          cy="50"
          r="38"
          stroke="rgba(250,250,251,0.20)"
          strokeWidth="3"
        />
        <circle cx="50" cy="12" r="6.5" fill="rgba(250,250,251,0.92)" />
        <circle cx="17.1" cy="69" r="6.5" fill="rgba(250,250,251,0.40)" />
        <circle cx="82.9" cy="69" r="6.5" fill="rgba(250,250,251,0.40)" />
      </g>

      <circle
        cx="50"
        cy="50"
        r="11.5"
        fill={`url(#nuc-${rawId})`}
        style={{
          transformBox: "fill-box",
          transformOrigin: "center",
          animation: "cloPulse 3.6s ease-in-out infinite",
        }}
      />
    </svg>
  );
}

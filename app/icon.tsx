import { ImageResponse } from "next/og";
import { ORBIT } from "@/app/components/OrbitMark";

export const contentType = "image/png";

/**
 * Tab icon for every route. Drawn from the same geometry as the in-app mark
 * (app/components/OrbitMark.tsx) — satori has no stylesheet, so the two brand
 * literals are passed directly rather than through --orbit-core.
 *
 * Kept at 512 so browsers and installed-app surfaces can downscale it cleanly.
 */
export const size = { width: 512, height: 512 };

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0A0D10",
        }}
      >
        <svg width={size.width * 0.72} height={size.height * 0.72} viewBox={ORBIT.viewBox}>
          <circle
            {...ORBIT.ring}
            stroke={ORBIT.inkColor}
            strokeWidth={ORBIT.ringStrokeWidth}
            opacity={ORBIT.ringOpacity}
            fill="none"
          />
          <circle {...ORBIT.core} fill={ORBIT.coreColor} />
          {ORBIT.satellites.map((sat, i) => (
            <circle
              key={`${sat.cx}-${sat.cy}`}
              {...sat}
              fill={ORBIT.inkColor}
              opacity={i === 0 ? 1 : ORBIT.dimOpacity}
            />
          ))}
        </svg>
      </div>
    ),
    size,
  );
}

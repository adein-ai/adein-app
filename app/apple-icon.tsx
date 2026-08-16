import { ImageResponse } from "next/og";
import { ORBIT } from "@/app/components/OrbitMark";

export const contentType = "image/png";

/** Home-screen icon. Same mark as app/icon.tsx at the size iOS asks for, and
 *  with more breathing room because the OS rounds the corners. */
export const size = { width: 180, height: 180 };

export default function AppleIcon() {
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
        <svg width={size.width * 0.62} height={size.height * 0.62} viewBox={ORBIT.viewBox}>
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

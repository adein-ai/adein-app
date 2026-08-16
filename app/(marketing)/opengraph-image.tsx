import { ImageResponse } from "next/og";
import { ORBIT } from "@/app/components/OrbitMark";
import { BRAND } from "@/app/components/site/site-config";

export const alt = `${BRAND.name} — ${BRAND.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Share card for links pasted into Slack, LinkedIn and X.
 * Generated at build time — no external assets, so it works under the CSP and
 * needs no font or image files in the repo.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(140deg, #0A0D10 0%, #050608 55%, #08201d 100%)",
          padding: 72,
          fontFamily: "sans-serif",
        }}
      >
        {/* wordmark — mark geometry and wordmark split both come from the
            shared constants, so the share card can't drift from the product */}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <svg width="44" height="44" viewBox={ORBIT.viewBox}>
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
          <div style={{ display: "flex", fontSize: 30, fontWeight: 600, color: ORBIT.inkColor }}>
            <span>{BRAND.wordmark.lead}</span>
            <span style={{ color: ORBIT.coreColor }}>{BRAND.wordmark.accent}</span>
            <span style={{ whiteSpace: "pre" }}>{BRAND.wordmark.trail}</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 128,
              fontWeight: 300,
              letterSpacing: -6,
              color: ORBIT.inkColor,
              lineHeight: 1,
            }}
          >
            {BRAND.tagline}
          </div>
          <div
            style={{
              marginTop: 28,
              fontSize: 30,
              color: "rgba(250,250,251,0.72)",
              maxWidth: 900,
              lineHeight: 1.35,
            }}
          >
            {`Every AI-visibility tool hands you a score. ${BRAND.name} hands you the fix — and measures whether it moved.`}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            fontSize: 22,
            letterSpacing: 4,
            color: "#A9DED6",
            fontWeight: 500,
          }}
        >
          FIND IT · FIX IT · PROVE IT
        </div>
      </div>
    ),
    size,
  );
}

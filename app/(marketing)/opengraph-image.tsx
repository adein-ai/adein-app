import { ImageResponse } from "next/og";

export const alt = "ClerAEO AI — Be the answer.";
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
        {/* wordmark */}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <svg width="44" height="44" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="31" stroke="#FAFAFB" strokeWidth="4" opacity="0.35" fill="none" />
            <circle cx="50" cy="50" r="13" fill="#21BCA9" />
            <circle cx="50" cy="19" r="8" fill="#FAFAFB" />
            <circle cx="77" cy="65" r="8" fill="#FAFAFB" opacity="0.55" />
            <circle cx="23" cy="65" r="8" fill="#FAFAFB" opacity="0.55" />
          </svg>
          <div style={{ display: "flex", fontSize: 30, fontWeight: 600, color: "#FAFAFB" }}>
            <span>Cler</span>
            <span style={{ color: "#21BCA9" }}>AEO</span>
            <span>&nbsp;AI</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 128,
              fontWeight: 300,
              letterSpacing: -6,
              color: "#FAFAFB",
              lineHeight: 1,
            }}
          >
            Be the answer.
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
            Every AI-visibility tool hands you a score. ClerAEO AI hands you the fix —
            and measures whether it moved.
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

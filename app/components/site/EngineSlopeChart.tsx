/**
 * EngineSlopeChart — ported from Claude Design project 9c4f30cf, block 9c
 * ("Slope / parallel lines — each brand's trajectory across engines").
 *
 * Marketing-site adaptation: the design's card shell and "9c" option label are
 * dropped. The block is chrome-less — transparent background, no border,
 * radius or shadow — so it sits directly on the site's light content stage
 * (#E9ECEC). The chart itself is unchanged SVG, now fluid instead of 700px.
 *
 * Server component: no hooks, no event handlers, no client bundle.
 */

const BODY = "var(--ds-body)";
const MUTED = "var(--ds-muted)";
const MUTED_SOFT = "var(--ds-muted-soft)";
const LINE = "var(--ds-line)";
const LINE_STRONG = "var(--ds-line-strong)";
const TEAL = "var(--ds-teal)";

const FONT = "var(--font-inter), Inter, system-ui, sans-serif";

interface Brand {
  name: string;
  color: string;
  /** polyline points across ChatGPT · Perplexity · Gemini · Claude · Copilot */
  points: string;
  strokeWidth: number;
  opacity?: number;
  /** node radius; omitted when the brand is drawn without markers */
  dotRadius?: number;
  you?: boolean;
}

/** Painted back-to-front: context brands first, then the two headline lines. */
const BRANDS: readonly Brand[] = [
  {
    name: "NorthPeak",
    color: "#7e8b6a",
    points: "70,130.8 200,159.6 330,118.2 460,134.4 590,125.4",
    strokeWidth: 2,
    opacity: 0.85,
  },
  {
    name: "Globex",
    color: "#b0846a",
    points: "70,98.4 200,112.8 330,121.8 460,105.6 590,91.2",
    strokeWidth: 2,
    opacity: 0.9,
  },
  {
    name: "RivalBrand",
    color: "#5e7ca3",
    points: "70,64.2 200,73.2 330,87.6 460,80.4 590,78.6",
    strokeWidth: 2.5,
    dotRadius: 3.5,
  },
  {
    name: "Acme",
    color: TEAL,
    points: "70,69.6 200,93 330,116.4 460,82.2 590,123.6",
    strokeWidth: 3,
    dotRadius: 4,
    you: true,
  },
];

/** Legend order reads top brand first, so it is the reverse of paint order. */
const LEGEND: readonly Brand[] = [...BRANDS].reverse();

const ENGINE_LABELS: ReadonlyArray<{ name: string; x: number }> = [
  { name: "ChatGPT", x: 70 },
  { name: "Perplexity", x: 200 },
  { name: "Gemini", x: 330 },
  { name: "Claude", x: 460 },
  { name: "Copilot", x: 590 },
];

const GRID_Y: readonly number[] = [30, 75, 120, 165];
const Y_TICKS: ReadonlyArray<{ label: string; y: number }> = [
  { label: "100", y: 34 },
  { label: "50", y: 124 },
  { label: "0", y: 214 },
];

function parsePoints(points: string): ReadonlyArray<readonly [number, number]> {
  return points.split(" ").map((pair) => {
    const [x, y] = pair.split(",");
    return [Number(x), Number(y)] as const;
  });
}

export function EngineSlopeChart() {
  return (
    <div
      style={{
        background: "transparent",
        fontFamily: FONT,
        fontWeight: 400,
        width: "100%",
        // The SVG scales its type with its width, so an unbounded stretch makes
        // the axis labels tower over the rest of the page. Cap it near the
        // source's 700px and centre it instead.
        maxWidth: 880,
        margin: "0 auto",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.07em",
              textTransform: "uppercase",
              color: MUTED,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: 999, background: TEAL }} />
            Visibility by platform
          </div>
          <div style={{ fontSize: 12.5, color: MUTED, marginTop: 6 }}>
            Cross-engine profile · last 7 days
          </div>
        </div>
        <div
          style={{
            display: "flex",
            gap: 14,
            flexWrap: "wrap",
            justifyContent: "flex-end",
          }}
        >
          {LEGEND.map((brand) => (
            <span
              key={brand.name}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 11.5,
                fontWeight: 500,
                color: BODY,
              }}
            >
              <span
                style={{ width: 12, height: 3, borderRadius: 2, background: brand.color }}
              />
              {brand.name}
              {brand.you ? (
                <span style={{ color: TEAL, fontWeight: 600 }}>(you)</span>
              ) : null}
            </span>
          ))}
        </div>
      </div>

      <svg
        viewBox="0 0 660 250"
        style={{ width: "100%", height: "auto", marginTop: 14 }}
        role="img"
        aria-label="Visibility of Acme, RivalBrand, Globex and NorthPeak across ChatGPT, Perplexity, Gemini, Claude and Copilot"
      >
        {GRID_Y.map((y) => (
          <line key={y} x1="70" y1={y} x2="590" y2={y} style={{ stroke: LINE }} strokeWidth="1" />
        ))}
        <line x1="70" y1="210" x2="590" y2="210" style={{ stroke: LINE_STRONG }} strokeWidth="1" />

        {Y_TICKS.map((tick) => (
          <text
            key={tick.label}
            x="60"
            y={tick.y}
            textAnchor="end"
            style={{ font: `400 10px ${FONT}`, fill: MUTED_SOFT }}
          >
            {tick.label}
          </text>
        ))}

        {BRANDS.map((brand) => (
          <polyline
            key={brand.name}
            points={brand.points}
            fill="none"
            style={{ stroke: brand.color }}
            strokeWidth={brand.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={brand.opacity}
          />
        ))}

        {BRANDS.filter((brand) => brand.dotRadius !== undefined).map((brand) =>
          parsePoints(brand.points).map(([cx, cy]) => (
            <circle
              key={`${brand.name}-${cx}`}
              cx={cx}
              cy={cy}
              r={brand.dotRadius}
              style={{ fill: brand.color }}
            />
          )),
        )}

        {ENGINE_LABELS.map((engine) => (
          <text
            key={engine.name}
            x={engine.x}
            y="234"
            textAnchor="middle"
            style={{ font: `600 11px ${FONT}`, fill: BODY }}
          >
            {engine.name}
          </text>
        ))}
      </svg>

      <div style={{ fontSize: 11, color: MUTED_SOFT, marginTop: 4 }}>
        A dip in the line flags an engine where that brand under-indexes — yours is weakest on
        Gemini &amp; Copilot.
      </div>
    </div>
  );
}

export default EngineSlopeChart;

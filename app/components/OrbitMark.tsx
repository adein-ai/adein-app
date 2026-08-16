/** Geometry and the two brand literals for the orbit mark.
 *
 *  Exported because three surfaces cannot use the stylesheet: app/icon.tsx,
 *  app/apple-icon.tsx and app/(marketing)/opengraph-image.tsx render through
 *  satori, which has no CSS. They draw the same circles from these constants
 *  with the literal colors, so the raster marks can never drift from the SVG.
 */
export const ORBIT = {
  viewBox: "0 0 100 100",
  ring: { cx: 50, cy: 50, r: 31 },
  ringStrokeWidth: 4,
  ringOpacity: 0.35,
  core: { cx: 50, cy: 50, r: 13 },
  /** First one leads, so the spin reads as direction; the other two trail. */
  satellites: [
    { cx: 50, cy: 19, r: 8 },
    { cx: 77, cy: 65, r: 8 },
    { cx: 23, cy: 65, r: 8 },
  ],
  dimOpacity: 0.55,
  /** On the web these are tokens, not literals: the ring and satellites take
   *  `currentColor` and the core reads `--orbit-core` (app/globals.css). */
  coreColor: "#21BCA9",
  inkColor: "#FAFAFB",
} as const;

/** The ClerAEO orbit mark — the one logo, on every surface: static ring +
 *  accent core, three satellites on a spin. In the app it doubles as the
 *  loading indicator (founder call 2026-08-10: no anonymous circles — the
 *  brand does the waiting). Colors are token-aware, not hardcoded: the ring
 *  and satellites follow `currentColor` so the mark takes the ink of whatever
 *  it sits in, and the core reads `--orbit-core`, which each surface sets once
 *  in app/globals.css.
 *
 *  `durationSeconds`: 9 matches the site's calm nav spin — pass ~1.6 for
 *  actual loading states so the motion reads as work.
 */
export function OrbitMark({
  size = 20,
  spin = true,
  durationSeconds = 9,
  className,
}: {
  size?: number;
  spin?: boolean;
  durationSeconds?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={ORBIT.viewBox}
      fill="none"
      aria-hidden
      className={className ? `orbit-mark ${className}` : "orbit-mark"}
    >
      <circle className="orbit-mark-ring" {...ORBIT.ring} />
      <circle className="orbit-mark-core" {...ORBIT.core} />
      <g
        className={spin ? "orbit-mark-spin" : undefined}
        style={spin ? { animationDuration: `${durationSeconds}s` } : undefined}
      >
        {ORBIT.satellites.map((sat, i) => (
          <circle
            key={`${sat.cx}-${sat.cy}`}
            className={i === 0 ? "orbit-mark-sat" : "orbit-mark-sat is-dim"}
            {...sat}
          />
        ))}
      </g>
    </svg>
  );
}

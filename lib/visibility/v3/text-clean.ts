import { ANSWER_TEXT_MAX_CHARS, INTERFACE_NOISE_PATTERNS } from "./constants";

/** Remove interface strings the consumer surfaces leak into answer text; collapse blank runs; cap length. */
export function cleanAnswerText(text: string | null | undefined): string | null {
  if (typeof text !== "string") return null;
  let out = text.replace(/\r\n/g, "\n");
  for (const pattern of INTERFACE_NOISE_PATTERNS) {
    out = out.replace(new RegExp(pattern.source, pattern.flags), "");
  }
  out = out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!out) return null;
  return out.length > ANSWER_TEXT_MAX_CHARS ? out.slice(0, ANSWER_TEXT_MAX_CHARS) : out;
}

/** Cap a stored HTML fragment by byte length (never the full page). */
export function capHtml(html: string | null | undefined, maxBytes: number): string | null {
  if (typeof html !== "string" || !html.trim()) return null;
  const buf = Buffer.from(html, "utf8");
  if (buf.byteLength <= maxBytes) return html;
  return buf.subarray(0, maxBytes).toString("utf8").replace(/[�]+$/, "");
}

/** Bright Data ChatGPT pages carry data-build="prod-..."; a change is a version boundary. */
export function extractPageBuildId(html: string | null | undefined): string | null {
  if (typeof html !== "string") return null;
  const m = html.match(/data-build="([^"]{1,80})"/);
  return m ? m[1] : null;
}

export function inferBrandFromInput(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  const looksLikeUrl =
    trimmed.includes(".") &&
    (trimmed.startsWith("http") || !trimmed.includes(" "));

  if (!looksLikeUrl) return trimmed;

  try {
    const url = new URL(
      trimmed.startsWith("http") ? trimmed : `https://${trimmed}`
    );
    const host = url.hostname.replace(/^www\./, "");
    const base = host.split(".")[0] ?? host;
    return base.charAt(0).toUpperCase() + base.slice(1);
  } catch {
    return trimmed;
  }
}

export function normalizeCompetitorName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

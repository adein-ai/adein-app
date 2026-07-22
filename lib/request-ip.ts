export function getClientIp(request: Request): string {
  // Prefer platform-set headers over x-forwarded-for, whose leftmost entries
  // are client-controlled and trivially spoofable.
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const cfConnecting = request.headers.get("cf-connecting-ip")?.trim();
  if (cfConnecting) return cfConnecting;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    // Rightmost entry is appended by the closest (trusted) proxy.
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last;
  }

  return "unknown";
}

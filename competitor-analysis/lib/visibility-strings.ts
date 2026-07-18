export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

const LEGAL_SUFFIXES = [
  " inc",
  " inc.",
  " llc",
  " ltd",
  " ltd.",
  " co",
  " co.",
  " corp",
  " corp.",
  ".com",
  ".in",
  ".co",
];

export function canonicalBrandKey(name: string): string {
  let key = normalizeName(name).toLowerCase();
  for (const suffix of LEGAL_SUFFIXES) {
    if (key.endsWith(suffix)) {
      key = key.slice(0, -suffix.length).trim();
    }
  }
  return key.replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
}

// One tracked entity per response = one mention (SoV PRD): aliases and
// shortened/compact spellings resolve to the canonical tracked entity.
export function matchesTrackedName(raw: string, tracked: string): boolean {
  const a = canonicalBrandKey(raw);
  const b = canonicalBrandKey(tracked);
  if (a.length === 0 || b.length === 0) return false;
  if (a === b) return true;
  // Space-insensitive match for compact spellings ("Cler AEO" ↔ "ClerAEO").
  if (a.replace(/ /g, "") === b.replace(/ /g, "")) return true;
  // Leading-word match for shortened names ("Plum" ↔ "Plum Goodness").
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length >= 4 && longer.startsWith(`${shorter} `);
}

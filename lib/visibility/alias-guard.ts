// Generic-alias guard (Day 0 finding 2026-09-29): Onlinesurvey.ai was saved with the alias
// "market research", so every answer containing that phrase counted as a brand mention (61 of 64
// "mentions" were that phrase; the brand itself was named in none). An alias made only of common
// category words is not a name. It is kept only when it spells the full brand name
// ("Online Survey AI" for Onlinesurvey.ai).

const GENERIC_WORDS = new Set(
  (
    "a an the and or of for to in on with by at from your our my best top new free online offline " +
    "ai app apps tool tools software platform platforms service services solution solutions system " +
    "systems company companies brand brands product products store shop market markets marketing " +
    "research survey surveys form forms poll polls feedback insight insights data analytics analysis " +
    "report reports panel panels study studies customer customers consumer consumers user users team " +
    "teams business businesses enterprise digital cloud tech technology web site website mobile " +
    "global india indian usa us uk international private limited pvt ltd inc llc co corp group " +
    "labs lab studio studios hq official skincare skin care beauty cosmetics cosmetic hair body face " +
    "wash serum serums cream creams sunscreen lotion oil oils gel moisturiser moisturizer cleanser " +
    "toner mask health healthcare wellness fitness nutrition protein supplement supplements food foods " +
    "drink drinks natural organic ayurvedic herbal pure clean fashion clothing apparel shoes " +
    "electronics home kitchen finance financial bank banking insurance travel education learning"
  ).split(/\s+/)
);

const compact = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** True when every word of the alias is a common category word and it is not a spelling of the brand. */
export function isGenericAlias(alias: string, brandName: string): boolean {
  const words = alias.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length === 0) return true;
  if (!words.every((w) => GENERIC_WORDS.has(w))) return false;
  // Kept only when it spells the FULL brand name ("Online Survey AI" = Onlinesurvey.ai). A partial
  // spelling made of common words ("online survey") matches ordinary text, so it is not a name.
  return compact(alias) !== compact(brandName);
}

export function filterGenericAliases(aliases: string[], brandName: string): string[] {
  return aliases.filter((alias) => !isGenericAlias(alias, brandName));
}

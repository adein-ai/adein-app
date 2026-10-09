// One brief recipe per card type (2026-10-09), and the card-consistency check that runs on
// every draft. The recipe tells the model the structure, the list and the length; the check
// proves the draft followed the card: every verified change covered once, in order, nothing
// added, conditions and disclosures kept, real buyer prompts used. Pure, no I/O.

import type { OpportunityRow } from "@/lib/opportunities/store";

export type BriefKind =
  | "improve"
  | "create"
  | "comparison"
  | "product_gap"
  | "pick_page"
  | "conditional_claim"
  | "get_listed"
  | "retail_listing"
  | "community"
  | "legacy";

type CardLike = Pick<OpportunityRow, "gapType" | "dedupKey" | "recType" | "affectedPrompts"> & {
  grounding?: { changes?: string[]; earlySignal?: string | null } | null;
};

export function briefKind(card: Pick<OpportunityRow, "gapType" | "dedupKey">): BriefKind {
  const key = card.dedupKey;
  if (card.gapType === "work") {
    if (key.startsWith("work:improve:")) return "improve";
    if (key.startsWith("work:gap:")) return "product_gap";
    if (key.startsWith("work:choose:")) return "pick_page";
    if (key.startsWith("work:claim:")) return "conditional_claim";
    if (/^work:create:(brand_list|comparison):/.test(key)) return "comparison";
    if (key.startsWith("work:create:")) return "create";
  }
  if (key.startsWith("citedpage:earned:")) return "get_listed";
  if (key.startsWith("citedpage:listing:")) return "retail_listing";
  if (key.startsWith("citedpage:community:")) return "community";
  return "legacy";
}

/** Kinds whose numbered list must match the card's changes one to one. */
const STEP_KINDS = new Set<BriefKind>(["improve", "create", "comparison", "product_gap", "pick_page", "conditional_claim"]);

/** Word range per kind; drafts over 1.3x the top are sent back. */
export const LENGTH: Record<BriefKind, [number, number]> = {
  improve: [150, 380],
  create: [200, 420],
  comparison: [200, 420],
  product_gap: [110, 260],
  pick_page: [140, 320],
  conditional_claim: [100, 240],
  get_listed: [150, 320],
  retail_listing: [110, 260],
  community: [120, 280],
  legacy: [250, 450],
};

export function recipeFor(kind: BriefKind, brandName: string, changeCount: number): string {
  const [min, max] = LENGTH[kind];
  const steps = `a numbered list with exactly ${changeCount} item${changeCount === 1 ? "" : "s"}, one per CARD CHANGE, in the same order, each starting with that change in your own short words`;
  const length = `Length: ${min} to ${max} words. For every recipe, product claims in publishable wording require listed fact tags. Page text locates the change only. If a recipe mentions placeholders, put them in a separate customer-confirmation instruction, never in Paste-ready copy. Keep each Paste-ready copy passage on the same line as its label. Do not write a closing sentence: ClerAEO adds the closing line for this card type.`;
  switch (kind) {
    case "improve":
      return `RECIPE (improve an existing page): one or two opening sentences, then ${steps}. For each item say where on the CURRENT PAGE it goes (name the real title, H1 or heading). Put the exact wording on a separate line beginning "Paste-ready copy:", with product claims built only from listed product facts. Put missing evidence in a separate customer-confirmation instruction. No new page, no other changes. ${length}`;
    case "create":
      return `RECIPE (one new page): one or two opening sentences, then the exact first two sentences of the new page on a separate line beginning "Paste-ready copy:". They answer the first BUYER PROMPT directly and name ${brandName}, built only with the FILL-IN PATTERN; with no listed product facts, write a "Customer confirmation required:" line asking for the proof points instead. Then ${steps}, each saying what that part of the page must contain and placing any exact wording on its own "Paste-ready copy:" line. Product claims only from listed facts; missing evidence belongs in a separate customer-confirmation instruction. No other pages, except the links the card asks for. ${length}`;
    case "comparison":
      return `RECIPE (a comparison ${brandName} publishes itself): one or two opening sentences, then the page's first line on a separate line beginning "Paste-ready copy:", written exactly as "Disclosure: ${brandName} makes one of the products compared here." Put the exact first two sentences that answer the first BUYER PROMPT on another "Paste-ready copy:" line, built only with the FILL-IN PATTERN; with no listed product facts, write a "Customer confirmation required:" line asking for those sentences' proof points instead. Then ${steps}, with any other exact wording on its own "Paste-ready copy:" line. Describe competitors only with details stated in the task context; anything else about a competitor goes on a \"Customer confirmation required:\" line for the team to verify, never in Paste-ready copy. Be fair. The page never calls itself independent or unbiased. ${length}`;
    case "product_gap":
      return `RECIPE (product gap, ClerAEO does not know whether ${brandName} sells this): one or two opening sentences, then ${steps}. Item 1 starts with "Only if ${brandName} sells" and says what that product's own page must answer, quoting the BUYER PROMPTS. Item 2 covers the case where it does not: record the demand, publish nothing about a product ${brandName} does not sell. Never write as if the product exists. ${length}`;
    case "pick_page":
      return `RECIPE (two of the brand's pages fit equally): one or two opening sentences, then ${steps}. Item 1 helps the team choose, using what each CURRENT PAGE says it is for. Item 2 says what to change on the chosen page only, using only what that page already says. Never change both pages and never merge them. ${length}`;
    case "conditional_claim":
      return `RECIPE (conditional claim, the page does not say this today): one or two opening sentences, then ${steps}. The item starts with "Only if" and the condition, names where on the CURRENT PAGE the statement goes, and gives the exact wording. Then say plainly: if it is not true, change nothing. ${length}`;
    case "get_listed":
      return `RECIPE (get ${brandName} added to a page it does not own): this is outreach, not a content brief, so never tell the team to write or change a page on ${brandName}'s own site. Cover, in prose or one short numbered list: which page to target (its real title from the CURRENT PAGE block), how to reach the publisher (the route the page shows if it shows one, otherwise the site's own contact or editor page; never invent a name or an email address), a ready-to-send request of 3 to 5 sentences that states only exact product-fact quotes with their tags (who it suits only if a fact quote says so; otherwise a \"Customer confirmation required:\" line). With few or no product facts, keep the request to the brand name and the buyer prompts and add one \"Customer confirmation required:\" line asking the team for two or three proof points with their source pages, and the one-line entry the page could add. If the page is published by a competitor, keep the request short and factual and never criticise them. ${length}`;
    case "retail_listing":
      return `RECIPE (get the product into a retailer's category page): never suggest outreach to the retailer's editors or new content on ${brandName}'s site. Cover: confirming ${brandName} sells on that retailer, checking in the seller account that the product is mapped to that category, and making the product's retailer title and attributes use the category's own terms only where they are true. Product claims only from the facts. ${length}`;
    case "community":
      return `RECIPE (join a discussion AI cites): draft one genuinely useful reply that answers the thread's question (the BUYER PROMPTS), names ${brandName} once, and discloses the affiliation in plain words, for example "I work at ${brandName}". Tell the team to read and follow the forum's rules on self-promotion and links, and to post from one real, named account. Never suggest multiple accounts, repeated posts or upvote requests. ${length}`;
    case "legacy":
      return `RECIPE: follow the instruction below. Use at most one list. ${length}`;
  }
}

export function earlySignalBlock(reason: string | null | undefined): string {
  if (!reason) return "";
  return `EARLY SIGNAL: ClerAEO puts this card's "Early signal:" sentence at the top of the brief itself. Do not write an early-signal sentence or give a reason of your own; open with one sentence on what the team should check first, then follow the recipe. Never present the work as certain.`;
}

/** The fixed closing line per card type, added by code so it never drifts. */
export function closingLine(kind: BriefKind, brandName: string): string {
  switch (kind) {
    case "product_gap":
    case "conditional_claim":
      return "Only act on the condition above, then leave the page unchanged until AI answers have been re-measured.";
    case "get_listed":
      return `Send the request once from a named ${brandName} address and do not follow up more than once.`;
    case "retail_listing":
      return "Change only true attributes, then leave the listing unchanged until AI answers have been re-measured.";
    case "community":
      return "Post the reply once, from one real named account, and do not ask anyone to upvote it.";
    case "legacy":
      return "Make only the change above, then re-measure AI answers before changing anything else.";
    default:
      return "Publish only the changes above, then change nothing else on the page until AI answers have been re-measured.";
  }
}

/** Code-inserted frame: the card's own early-signal reason verbatim on top, the fixed closing line at the end. */
export function frameBrief(body: string, kind: BriefKind, brandName: string, earlySignal?: string | null): string {
  const reason = earlySignal?.trim();
  const top = reason ? `Early signal: ${/[.!?]$/.test(reason) ? reason : `${reason}.`}\n\n` : "";
  // The model's own "Early signal:" label would duplicate the code-inserted one; dashes are
  // replaced, never shown (house rule), so a stray one cannot block or reach the customer.
  const clean = body
    .trim()
    .replace(/^early signal:\s*/i, "")
    .replace(/\s*[–—]\s*/g, ", ");
  return `${top}${dedupeConfirmations(clean)}\n\n${closingLine(kind, brandName)}`;
}

/** Drop repeated "Customer confirmation required:" lines (same text after normalising). */
export function dedupeConfirmations(text: string): string {
  const seen = new Set<string>();
  return text
    .split("\n")
    .filter((line) => {
      if (!/^\s*customer confirmation required:/i.test(line)) return true;
      const key = line.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join("\n");
}

// ── Card-consistency check ───────────────────────────────────────────────────

const LABELLED_LINE = /^\s*(?:paste-ready copy:|customer confirmation required:|confirm this with the customer before publishing:)/i;

/** Top-level numbered items ("1. ", "2) "), with their text up to the next item or blank line. */
export function numberedItems(brief: string): string[] {
  const items: string[] = [];
  let current: string | null = null;
  for (const line of brief.split("\n")) {
    const m = line.match(/^\s{0,3}(\d{1,2})[.)]\s+(.*)$/);
    // Copy and confirmation lines belong to the step but are not its instruction.
    if (!m && current !== null && LABELLED_LINE.test(line)) {
      items.push(current);
      current = null;
      continue;
    }
    if (m) {
      if (current !== null) items.push(current);
      current = m[2];
    } else if (current !== null) {
      if (line.trim() === "") {
        items.push(current);
        current = null;
      } else {
        current += ` ${line.trim()}`;
      }
    }
  }
  if (current !== null) items.push(current);
  return items;
}

const norm = (s: string) => s.toLowerCase().replace(/[“”"'‘’?.!]/g, "").replace(/\s+/g, " ").trim();

/**
 * Blocking structural problems only, in words the corrective retry can act on. Empty = the
 * structure follows the card. Product-claim and scope judgment belongs to the AI reviewer;
 * word-matching judgments were too brittle to block on (founder decision 2026-10-09).
 */
export function cardMismatches(brief: string, card: CardLike, brandName: string): string[] {
  const kind = briefKind(card);
  const issues: string[] = [];
  const changes = card.grounding?.changes ?? [];
  const items = numberedItems(brief);

  if (STEP_KINDS.has(kind) && changes.length > 0 && items.length !== changes.length) {
    issues.push(`The numbered list must have exactly ${changes.length} item${changes.length === 1 ? "" : "s"}, one per card change in order; the draft has ${items.length}.`);
  }
  if ((brief.match(/^\s{0,3}1[.)]\s+/gm) ?? []).length > 1) issues.push("Use at most one numbered list.");
  if ((kind === "conditional_claim" || kind === "product_gap") && !/\bonly if\b/i.test(brief)) {
    issues.push('Keep the card\'s condition: write the conditional step as "Only if ...".');
  }
  if (kind === "comparison") {
    const required = norm(`Disclosure: ${brandName} makes one of the products compared here.`);
    const lines = brief.split("\n").filter((l) => /disclosure:/i.test(l));
    if (!lines.some((line) => norm(line.replace(/^\s*Paste-ready copy:\s*/i, "")) === required)) {
      issues.push(`Include the disclosure line exactly: "Disclosure: ${brandName} makes one of the products compared here."`);
    }
  }
  if (/[–—]/.test(brief)) issues.push("Replace every em dash and en dash with a comma, a period or a colon.");
  return issues;
}

/** Non-blocking: a length note for the reviewer and the retry, never a refusal on its own. */
export function lengthNote(brief: string, kind: BriefKind): string | null {
  const words = brief.split(/\s+/).filter(Boolean).length;
  const [min, max] = LENGTH[kind];
  return words < min || words > max ? `The draft has ${words} words; the recipe asks for ${min} to ${max}.` : null;
}

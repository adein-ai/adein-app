import type { BotMatrixRow, BotType } from "./types";

// Curated AI-bot list (Peec-inspired 48-bot list trimmed to the 16 that matter).
export const AI_BOTS: Array<{ name: string; type: BotType }> = [
  { name: "GPTBot", type: "training" },
  { name: "OAI-SearchBot", type: "search" },
  { name: "ChatGPT-User", type: "userQuery" },
  { name: "ClaudeBot", type: "training" },
  { name: "Claude-SearchBot", type: "search" },
  { name: "anthropic-ai", type: "training" },
  { name: "PerplexityBot", type: "search" },
  { name: "Perplexity-User", type: "userQuery" },
  { name: "Google-Extended", type: "training" },
  { name: "GoogleOther", type: "training" },
  { name: "Bytespider", type: "training" },
  { name: "CCBot", type: "training" },
  { name: "Amazonbot", type: "training" },
  { name: "Applebot-Extended", type: "training" },
  { name: "Meta-ExternalAgent", type: "training" },
  { name: "cohere-ai", type: "training" },
];

interface RobotsGroup {
  agents: string[];
  rules: Array<{ allow: boolean; path: string }>;
}

export function parseRobots(txt: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;

  for (const rawLine of txt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (field === "allow" || field === "disallow") {
      if (current) {
        current.rules.push({ allow: field === "allow", path: value });
      }
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

function matchingGroup(groups: RobotsGroup[], botName: string): RobotsGroup | null {
  const bot = botName.toLowerCase();
  let exact: RobotsGroup | null = null;
  let wildcard: RobotsGroup | null = null;
  for (const group of groups) {
    if (group.agents.some((a) => a === bot)) exact = exact ?? group;
    else if (group.agents.some((a) => a === "*")) wildcard = wildcard ?? group;
  }
  return exact ?? wildcard;
}

function ruleMatches(rulePath: string, target: string): boolean {
  if (rulePath === "") return false;
  // Naive wildcard handling: match on the prefix before the first '*'.
  const starIndex = rulePath.indexOf("*");
  const prefix = starIndex === -1 ? rulePath : rulePath.slice(0, starIndex);
  return target.startsWith(prefix) || prefix === "/";
}

export function evaluateBot(
  groups: RobotsGroup[],
  botName: string
): Omit<BotMatrixRow, "bot" | "type"> {
  const group = matchingGroup(groups, botName);
  if (!group) {
    return {
      status: "allowed",
      matchedGroup: "(none)",
      matchedRule: "(no rules)",
      reason: "No robots.txt rules apply to this bot",
    };
  }
  const groupLabel = group.agents.join(", ");

  // Longest-match precedence for root access; tie → Allow wins.
  let best: { allow: boolean; path: string } | null = null;
  for (const rule of group.rules) {
    if (!ruleMatches(rule.path, "/")) continue;
    if (
      !best ||
      rule.path.length > best.path.length ||
      (rule.path.length === best.path.length && rule.allow && !best.allow)
    ) {
      best = rule;
    }
  }

  const hasAnyDisallow = group.rules.some((r) => !r.allow && r.path !== "");
  if (best && !best.allow) {
    return {
      status: "blocked",
      matchedGroup: groupLabel,
      matchedRule: `Disallow: ${best.path}`,
      reason: "Root access is disallowed for this bot",
    };
  }
  if (hasAnyDisallow) {
    return {
      status: "partial",
      matchedGroup: groupLabel,
      matchedRule: best ? `${best.allow ? "Allow" : "Disallow"}: ${best.path}` : "(no root rule)",
      reason: "Root is accessible but some paths are disallowed",
    };
  }
  return {
    status: "allowed",
    matchedGroup: groupLabel,
    matchedRule: best ? `Allow: ${best.path}` : "(no disallow rules)",
    reason: "All paths are accessible to this bot",
  };
}

export function checkAiBots(robotsTxt: string | null): BotMatrixRow[] {
  // No robots.txt (or unreadable) → everything allowed by convention.
  const groups = robotsTxt ? parseRobots(robotsTxt) : [];
  return AI_BOTS.map((bot) => ({
    bot: bot.name,
    type: bot.type,
    ...(robotsTxt
      ? evaluateBot(groups, bot.name)
      : {
          status: "allowed" as const,
          matchedGroup: "(no robots.txt)",
          matchedRule: "(none)",
          reason: "No robots.txt found — all bots allowed by default",
        }),
  }));
}

/** Status of the three key citation bots, used by the crawlability dimension. */
export function keyBotsStatus(
  matrix: BotMatrixRow[]
): "allowed" | "partial" | "blocked" {
  const key = ["GPTBot", "ClaudeBot", "PerplexityBot"];
  const rows = matrix.filter((row) => key.includes(row.bot));
  if (rows.every((row) => row.status === "allowed")) return "allowed";
  if (rows.every((row) => row.status === "blocked")) return "blocked";
  return "partial";
}

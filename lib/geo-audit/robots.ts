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

export interface RobotsGroup {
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

/** All groups naming the bot, merged (RFC 9309); else all "*" groups merged; else null. */
export function matchingGroup(groups: RobotsGroup[], botName: string): RobotsGroup | null {
  const bot = botName.toLowerCase();
  const merge = (list: RobotsGroup[]): RobotsGroup | null =>
    list.length === 0 ? null : { agents: [...new Set(list.flatMap((g) => g.agents))], rules: list.flatMap((g) => g.rules) };
  return merge(groups.filter((g) => g.agents.includes(bot))) ?? merge(groups.filter((g) => g.agents.includes("*")));
}

const MAX_RULE_LENGTH = 512;

function decodePath(p: string): string {
  try {
    return decodeURIComponent(p);
  } catch {
    return p;
  }
}

/**
 * RFC 9309 matching: "*" = any characters, trailing "$" anchors the end.
 * Linear time (greedy glob with one backtrack point), never a RegExp, so a
 * hostile robots.txt cannot stall the server. Percent-encoding is normalised.
 * Empty or oversized rules match nothing.
 */
export function ruleMatches(rulePath: string, target: string): boolean {
  if (rulePath === "" || rulePath.length > MAX_RULE_LENGTH) return false;
  const anchored = rulePath.endsWith("$");
  const pat = decodePath(anchored ? rulePath.slice(0, -1) : rulePath).replace(/\*+/g, "*");
  const str = decodePath(target);
  let p = 0;
  let s = 0;
  let star = -1;
  let mark = 0;
  while (s < str.length) {
    if (p < pat.length && pat[p] === "*") {
      star = p++;
      mark = s;
    } else if (p < pat.length && pat[p] === str[s]) {
      p++;
      s++;
    } else if (p === pat.length && !anchored) {
      return true; // prefix match, rest of the path is free
    } else if (star !== -1) {
      p = star + 1;
      s = ++mark;
    } else {
      return false;
    }
  }
  while (p < pat.length && pat[p] === "*") p++;
  return p === pat.length;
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
          reason: "No robots.txt found, all bots allowed by default",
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

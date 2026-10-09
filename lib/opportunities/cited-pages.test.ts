import assert from "node:assert/strict";
import { test } from "node:test";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import { buildCitedPageGaps, canonicalCitedUrl, closestOwnPage, pageTypeOf, readableSlug, topicTokens } from "./cited-pages";

test("citation URLs drop tracking but preserve semantic queries and reject unsafe shapes", () => {
  assert.equal(
    canonicalCitedUrl("http://www.nykaa.com/search/result?utm_source=ai&q=niacinamide#products"),
    "https://nykaa.com/search/result?q=niacinamide"
  );
  assert.equal(canonicalCitedUrl("https://user:secret@example.com/page"), null);
  assert.equal(canonicalCitedUrl(`https://example.com/${"x".repeat(2_100)}`), null);
});

test("page types follow Peec's URL types, from the URL", () => {
  assert.equal(pageTypeOf("https://www.qualtrics.com/"), "homepage");
  assert.equal(pageTypeOf("https://sprig.com/guides/best-ai-survey-platforms-2026-buyers-guide"), "listicle");
  assert.equal(pageTypeOf("https://www.guideflow.com/blog/survey-software-tools"), "listicle");
  assert.equal(pageTypeOf("https://x.com/blog/typeform-vs-qualtrics"), "comparison");
  assert.equal(pageTypeOf("https://sprig.com/guides/best-typeform-alternatives-2026-edition"), "alternative");
  assert.equal(pageTypeOf("https://x.com/blog/typeform-alternatives"), "alternative");
  assert.equal(pageTypeOf("https://www.surveymonkey.com/product/features/ai/"), "product_page");
  assert.equal(pageTypeOf("https://www.g2.com/products/qualtrics/reviews", "review"), "profile");
  assert.equal(pageTypeOf("https://www.reddit.com/r/x/comments/1", "ugc"), "discussion");
  assert.equal(pageTypeOf("https://help.surveymonkey.com/en/how-to-create-a-survey"), "how_to");
  assert.equal(pageTypeOf("https://x.com/blog/why-surveys-matter"), "article");
  assert.equal(pageTypeOf("not a url"), "article");
});

const s = (prompt: string, platform: string, mentioned: boolean, cited: string[], rivals = ["Qualtrics", "Typeform"]): VisibilitySampleInput => ({
  platform, topic: "T", prompt, brandMentioned: mentioned, position: null, indeterminate: false,
  sampledAt: "2026-10-08T06:00:00Z", citedUrls: cited, competitorNames: mentioned ? [] : rivals,
});

test("page gaps: only answers that leave the brand out, own site excluded, ranked by citations x competitors", () => {
  const roundup = "https://sprig.com/guides/best-ai-survey-tools?utm=x";
  const gaps = buildCitedPageGaps(
    [
      s("p1", "claude", false, [roundup, "https://onlinesurvey.ai/blog/a", "https://sprig.com/guides/best-ai-survey-tools/"]),
      s("p2", "gemini", false, [roundup, "https://g2.com/x"], ["Qualtrics"]),
      s("p3", "chatgpt", true, [roundup]),
    ],
    "https://onlinesurvey.ai",
    7,
    new Date("2026-10-08T12:00:00Z")
  );
  assert.equal(gaps[0].url, "https://sprig.com/guides/best-ai-survey-tools");
  assert.equal(gaps[0].citations, 2); // the brand-mentioned answer and the duplicate URL do not count
  assert.deepEqual(gaps[0].engines.sort(), ["claude", "gemini"]);
  assert.equal(gaps[0].gapScore, 4);
  assert.ok(!gaps.some((g) => g.domain === "onlinesurvey.ai"));
});

test("page gaps keep distinct search-result queries separate", () => {
  const gaps = buildCitedPageGaps(
    [s("p1", "claude", false, ["https://nykaa.com/search/result?q=niacinamide"]), s("p2", "gemini", false, ["https://nykaa.com/search/result?q=retinol"])],
    "https://brand.example",
    7,
    new Date("2026-10-08T12:00:00Z")
  );
  assert.deepEqual(gaps.map((gap) => gap.url).sort(), [
    "https://nykaa.com/search/result?q=niacinamide",
    "https://nykaa.com/search/result?q=retinol",
  ]);
});

test("closest own page: shared topic words with synonyms, at least two, roundups preferred", () => {
  const own = [
    "https://onlinesurvey.ai/blog/ai-survey-tools-compared-2026",
    "https://onlinesurvey.ai/blog/market-research-platform-enterprise",
    "https://onlinesurvey.ai/blog/best-survey-tools-research-consultants-agencies",
    "https://onlinesurvey.ai/pricing",
  ];
  assert.equal(closestOwnPage("https://sprig.com/guides/best-ai-survey-platforms-2026-buyers-guide", own)?.url, own[0]);
  assert.equal(closestOwnPage("https://www.displayr.com/best-survey-software-for-market-research/", own)?.url, own[1]);
  assert.equal(closestOwnPage("https://x.com/blog/crm-integrations", own), null);
  assert.deepEqual([...topicTokens("https://x.com/best-ai-survey-platforms-2026")].sort(), ["ai", "survey", "tool"]);
  assert.equal(readableSlug("https://sprig.com/guides/best-ai-survey-platforms-2026-buyers-guide"), "best ai survey platforms 2026 buyers guide");
});

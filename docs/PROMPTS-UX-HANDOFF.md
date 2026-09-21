# Prompts surface — implementation handoff

## Scope

Change **only** `Actions → Prompts` for this pass. Do not modify the
Recommendations section, its routing, its plan gates, or its task-creation
flows.

The live Prompts UI is currently driven from:

- `app/app/DashboardPageInner.tsx`
- `app/components/dashboard/YourPromptsPanel.tsx`
- `app/dashboard.css` (`pf-*` rules)

Use the existing dashboard tokens and existing dark/light theme behaviour.
Do **not** introduce a new blue/teal background, gradients, new shadows, or a
new sidebar treatment. The screenshots generated during exploration are not a
colour reference; the live ClerAEO UI is.

## Product model

The screen has two peer views controlled by one compact toggle at the top:

```ts
type PromptsView = "prompts" | "opportunities";
```

| View | Purpose | Must not contain |
| --- | --- | --- |
| `prompts` | Monitoring inventory: show the state of every tracked prompt. | Content prescriptions, create-task CTA, recommendation preview. |
| `opportunities` | Prioritize prompts whose monitoring state deserves review. | The actual recommendation, create-task CTA, or seven-engine data. |

Recommendations remain the one canonical location for actual advice and task
creation. Do not route either Prompts view to Recommendations in this change.

## Toggle

Replace the current `Tracked` / `Discover` sub-tabs **only in this page** with:

```tsx
<button aria-pressed={view === "prompts"}>Prompts ({total})</button>
<button aria-pressed={view === "opportunities"}>
  Opportunities ({opportunityCount})
</button>
```

- Keep this toggle directly beneath the page title.
- It must not change top-level navigation or URL section.
- `Discover` should remain accessible wherever it currently belongs, but is not
  part of this compact monitoring toggle.

## Prompts view

### Page copy

```text
Title: Prompts
Subtitle: Monitor where your brand appears across AI assistants.
Summary: {total} prompts · {strong} strong presence · {partial} partial · {measuring} measuring
```

### Table columns

```text
Prompt | Presence | Best position | Last checked | chevron
```

Do not render short engine IDs (`GPT`, `CLD`, `PPX`, `GEM`, etc.) in a table
row. Do not render a seven-engine row of logos, dots, or progress segments.

### Presence derivation

Use the row's **completed / measured** engine results only. Pending or failed
engines must not be treated as a negative result.

```ts
type Presence =
  | { tone: "positive"; label: "Strong presence"; detail: "Seen broadly" }
  | { tone: "attention"; label: "Partial presence"; detail: "Some gaps to review" }
  | { tone: "neutral"; label: "Still measuring"; detail: "More data needed" };

function getPresence(row: PortfolioPromptRow): Presence {
  const measured = row.engines.filter((engine) => engine.status === "complete");
  // Adapt `status` to the project’s actual result field. A pending engine is
  // intentionally excluded from the denominator.
  if (measured.length === 0) {
    return { tone: "neutral", label: "Still measuring", detail: "More data needed" };
  }

  const mentioned = measured.filter((engine) => engine.mentioned).length;
  if (mentioned === measured.length) {
    return { tone: "positive", label: "Strong presence", detail: "Seen broadly" };
  }
  return { tone: "attention", label: "Partial presence", detail: "Some gaps to review" };
}
```

Important implementation rule: do **not** show counts such as `4 / 7` unless
the product can explain exactly which seven engines were eligible in this
window. The simple state label is more honest and easier to scan.

`Best position` remains a rank (`#2`, `#2.5`, `—`), never a confidence label.
Show confidence separately only in the opportunity view.

### Row detail

A row click can expand or route to a detail page. Keep the initial detail
aggregate-first:

```text
Supporting evidence
• Your brand appears in some measured assistants.
• Strongest observed position: #2.
• Some assistants did not mention your brand.

View engine evidence →
```

Only `View engine evidence` may reveal the full list of engine names and their
individual outcome. Use full names (Claude, Gemini, Perplexity, ChatGPT,
Copilot); never abbreviations.

## Opportunities view

### Page copy

```text
Title: Prompts
Subtitle: Review the gaps that deserve attention.
Summary: {opportunityCount} opportunities · {highPotential} high potential · {toReview} to review
```

### Table columns

```text
Priority | Opportunity | Signal | Confidence | Potential | chevron
```

Example row:

```text
01 | Best niacinamide serum for oily skin | Partial presence | Early signal · 1 scan | High potential | ›
```

The Opportunities view should use the same aggregate state language as Prompts
(`Partial presence`, `Limited presence`, `Still measuring`). It should not list
individual engines, include a content brief, show a task CTA, or describe a
specific prescribed fix.

Opening an opportunity shows aggregate supporting evidence and, for Standard /
free plans, a quiet locked bridge:

```text
Recommended next move
ClerAEO can turn this signal into a prioritized content recommendation.
[ Unlock recommendations with Pro ]
```

This may be a future plan-gate implementation; do not build Recommendation
content into the Prompts surface now.

## Acceptance checklist

- [ ] Existing light/dark colour tokens are retained; no visual re-theme.
- [ ] `CLD`, `PPX`, `GEM`, `GPT`, etc. never appear in the list states.
- [ ] A user can scan a prompt’s state without interpreting a bar or seven logos.
- [ ] Pending/unmeasured engines never lower Presence.
- [ ] Best position is always rank data, never confidence data.
- [ ] Prompts and Opportunities do not duplicate Recommendations.
- [ ] No recommendation or create-task CTA is introduced in this scope.
- [ ] Full engine evidence is progressive disclosure only.

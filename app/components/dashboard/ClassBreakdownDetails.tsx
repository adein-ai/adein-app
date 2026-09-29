"use client";

import { useId, useState } from "react";
import { PROMPT_CLASSES, PROMPT_CLASS_LABELS, type ClassBreakdown } from "@/lib/visibility/prompt-class";
import { formatScorePercent } from "@/lib/visibility/v3/ui-labels";

/* "View details" under a Visibility figure: the Discovery, Comparison and Branded percentages
   behind it, and nothing else (founder spec 2026-09-29: no counts, weights or explanations). */
export function ClassBreakdownDetails({ byClass }: { byClass: ClassBreakdown }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div className="rd-cls">
      <button
        type="button"
        className="rd-link"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
      >
        View details
      </button>
      {open ? (
        <dl id={listId} className="rd-cls-list">
          {PROMPT_CLASSES.map((cls) => (
            <div key={cls}>
              <dt>{PROMPT_CLASS_LABELS[cls]}:</dt>
              <dd>{byClass[cls] === null ? "No data" : formatScorePercent(byClass[cls])}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

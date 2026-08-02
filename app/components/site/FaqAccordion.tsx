"use client";

import { useId, useState } from "react";

export type Faq = { q: string; a: string };

/**
 * Single-open accordion. The design animated max-height from a measured
 * scrollHeight; using a grid-rows transition instead gets the same easing
 * without needing to measure, and degrades to fully-open with JS disabled.
 *
 * All answers stay in the DOM so crawlers and AI answer engines can read them —
 * this page is meant to be citable.
 */
export function FaqAccordion({ items }: { items: Faq[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const base = useId();

  return (
    <div>
      {items.map((item, i) => {
        const isOpen = open === i;
        const panelId = `${base}-panel-${i}`;
        const buttonId = `${base}-button-${i}`;
        return (
          <div className="site-faq-row" key={item.q}>
            <h3 style={{ margin: 0 }}>
              <button
                type="button"
                id={buttonId}
                className="site-faq-q"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen(isOpen ? null : i)}
              >
                <span>{item.q}</span>
                <b className="site-faq-icon" aria-hidden>
                  {isOpen ? "−" : "+"}
                </b>
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              className="site-faq-body"
              data-open={isOpen ? "true" : "false"}
            >
              <div className="site-faq-body-inner">
                <p>{item.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

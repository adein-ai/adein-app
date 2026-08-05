"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Fade + rise a section as it enters the viewport, once.
 *
 * The content is server-rendered and visible by default; the hidden state is
 * only applied by this effect after mount, so crawlers, JS-off visitors and
 * reduced-motion users always see the finished page.
 */
export function Reveal({
  children,
  delay = 0,
  as: Tag = "div",
  className,
  id,
}: {
  children: ReactNode;
  delay?: number;
  as?: "div" | "section";
  className?: string;
  id?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    el.dataset.reveal = "pending";

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          // Reveal when the section enters — OR when it is already above the
          // viewport. Without the second condition a visitor who jumps past a
          // section (deep link, refresh with restored scroll, fast flick) never
          // triggers an intersection and the content stays hidden for good.
          if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
            el.dataset.reveal = "in";
            observer.disconnect();
            return;
          }
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    observer.observe(el);

    // Last-resort guard: content is never allowed to stay invisible because an
    // observer failed to fire for any reason.
    const failsafe = setTimeout(() => {
      if (el.dataset.reveal !== "in") el.dataset.reveal = "in";
      observer.disconnect();
    }, 4000);

    return () => {
      clearTimeout(failsafe);
      observer.disconnect();
    };
  }, []);

  return (
    <Tag
      ref={ref as never}
      id={id}
      className={className}
      style={{ transitionDelay: delay ? `${delay}ms` : undefined }}
    >
      {children}
    </Tag>
  );
}

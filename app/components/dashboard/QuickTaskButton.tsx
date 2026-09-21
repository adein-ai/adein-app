"use client";

import { apiFetch } from "@/lib/auth-client";
import { useEffect, useRef, useState } from "react";

/* QuickTask: one-click task creation from any data point that needs
   improvement (losing prompts, absent answers, citation gaps). Calm popup,
   pre-written title, dedupes server-side on the origin signature. */

export interface QuickTaskContext {
  /** Pre-written, editable task title. */
  title: string;
  originSection: "competitors" | "mentions" | "visibility" | "sources" | "site-health";
  /** Chip copy shown on the task list, e.g. `Competitors · "vitamin C serum"` */
  originLabel: string;
  /** Stable dedupe key, e.g. `competitors:they_win:<prompt>:<rival>` */
  originSignature: string;
  affectedPrompts?: string[];
}

type State = "idle" | "open" | "saving" | "done" | "exists" | "error";

export function QuickTaskButton({
  context,
  triggerLabel,
  triggerClassName,
}: {
  context: QuickTaskContext;
  /** Optional: replaces the default "+ Task" trigger text (and drops the plus icon). */
  triggerLabel?: string;
  /** Optional: replaces the default trigger class. */
  triggerClassName?: string;
}) {
  const [state, setState] = useState<State>("idle");
  const [title, setTitle] = useState(context.title);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const titleRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (state !== "open" && state !== "error") return;
    if (state === "open") titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setState("idle");
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        popRef.current &&
        !popRef.current.contains(t) &&
        !btnRef.current?.contains(t)
      ) {
        setState("idle");
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [state]);

  async function create() {
    setState("saving");
    setMessage(null);
    try {
      const res = await apiFetch("/api/workspace/tasks", {
        method: "POST",
        body: JSON.stringify({
          action: "quick_create",
          title,
          originSection: context.originSection,
          originLabel: context.originLabel,
          originSignature: context.originSignature,
          affectedPrompts: context.affectedPrompts ?? [],
          notes: note || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not create task");
      setState(json.existed ? "exists" : "done");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not create task");
      setState("error");
    }
  }

  if (state === "done" || state === "exists") {
    return (
      <span className="qt-created">
        <i className="ti ti-check" aria-hidden="true" />
        {state === "exists" ? "Already a task" : "Task created"}
      </span>
    );
  }

  return (
    <span className="qt-wrap">
      <button
        type="button"
        ref={btnRef}
        className={triggerClassName ?? "qt-btn"}
        onClick={() => {
          if (state === "open") {
            setState("idle");
            return;
          }
          const rect = btnRef.current?.getBoundingClientRect();
          if (rect) {
            // Fixed positioning escapes overflow-clipping table containers.
            const width = 300;
            const left = Math.max(
              8,
              Math.min(rect.right - width, window.innerWidth - width - 8)
            );
            const top = Math.min(rect.bottom + 8, window.innerHeight - 260);
            setAnchor({ top, left });
          }
          setTitle(context.title);
          setMessage(null);
          setState("open");
        }}
        aria-haspopup="dialog"
        aria-expanded={state === "open"}
      >
        {triggerLabel ? (
          triggerLabel
        ) : (
          <>
            <i className="ti ti-plus" aria-hidden="true" /> Task
          </>
        )}
      </button>

      {state === "open" || state === "saving" || state === "error" ? (
        <div
          ref={popRef}
          className="qt-pop"
          role="dialog"
          aria-label="Create task"
          style={anchor ? { position: "fixed", top: anchor.top, left: anchor.left, right: "auto" } : undefined}
        >
          <div className="qt-pop-origin">{context.originLabel}</div>
          <textarea
            ref={titleRef}
            className="qt-pop-title"
            value={title}
            rows={2}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Task title"
          />
          <input
            className="qt-pop-note"
            placeholder="Optional note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-label="Optional note"
          />
          {message ? <p className="qt-pop-error">{message}</p> : null}
          <div className="qt-pop-actions">
            <button
              type="button"
              className="dash-btn"
              onClick={() => setState("idle")}
              disabled={state === "saving"}
            >
              Cancel
            </button>
            <button
              type="button"
              className="dash-btn dash-btn-primary"
              onClick={() => void create()}
              disabled={state === "saving" || !title.trim()}
            >
              {state === "saving" ? "Creating…" : "Create task"}
            </button>
          </div>
        </div>
      ) : null}
    </span>
  );
}

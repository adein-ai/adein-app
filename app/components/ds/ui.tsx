"use client";

import { Icon, type IconName } from "@/app/components/ds/Icon";
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

/*
 * Design-system primitives (design-system/skills/adein-design-system/SKILL.md, "Components").
 * Every visual value lives in app/ds.css; these components only choose classes and wire
 * behaviour (aria-pressed toggles, menus that close on outside click and Esc).
 */

/** The missing-value mark (U+2014). Missing is never rendered as a zero. */
export const DASH = String.fromCharCode(0x2014);

/* Layout */

export function GroupLabel({ children }: { children: ReactNode }) {
  return (
    <div className="ds-group-label">
      <h2>{children}</h2>
    </div>
  );
}

/** A section: overline label + its rows, 16px apart. */
export function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ds-group">
      <GroupLabel>{label}</GroupLabel>
      {children}
    </div>
  );
}

type CardVariant = "default" | "flush" | "list" | "tight";

export function Card({
  children,
  variant = "default",
  className = "",
  as = "section",
  still = false,
  style,
  id,
  label,
}: {
  children: ReactNode;
  variant?: CardVariant;
  className?: string;
  as?: "section" | "div" | "article";
  /** No hover lift (cards holding wide interactive content). */
  still?: boolean;
  style?: CSSProperties;
  id?: string;
  label?: string;
}) {
  const Tag = as;
  const v = variant === "default" ? "" : ` ds-card--${variant}`;
  return (
    <Tag id={id} aria-label={label} className={`ds-card${v}${still ? " ds-card--still" : ""}${className ? ` ${className}` : ""}`} style={style}>
      {children}
    </Tag>
  );
}

export function CardHead({ title, action, titleId }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; titleId?: string }) {
  return (
    <div className="ds-card__head">
      <div className="ds-card__titles">
        <h3 className="ds-card__title" id={titleId}>
          {title}
        </h3>
        {/* Subtitles under card titles were removed (founder, 2026-11-22): titles stand alone. */}
      </div>
      {action ?? null}
    </div>
  );
}

/** The one link in a card head ("All competitors", "Details"). */
export function CardLink({ children, onClick, href }: { children: ReactNode; onClick?: () => void; href?: string }) {
  if (href) {
    return (
      <a className="ds-card__link" href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  }
  return (
    <button type="button" className="ds-card__link" onClick={onClick}>
      {children}
    </button>
  );
}

/* Numbers */

export type Direction = "up" | "down" | "flat";

/**
 * Direction by meaning, not by sign: on lower-is-better metrics (position) a negative change is good.
 * Returns null when there is no change to show (no previous value), never a flat zero.
 */
export function deltaOf(change: number | null | undefined, opts: { lowerIsBetter?: boolean; epsilon?: number } = {}): Direction | null {
  if (change === null || change === undefined || !Number.isFinite(change)) return null;
  const eps = opts.epsilon ?? 0.05;
  if (Math.abs(change) < eps) return "flat";
  const good = opts.lowerIsBetter ? change < 0 : change > 0;
  return good ? "up" : "down";
}

/** "▲ 4.1 pts". The arrow follows meaning (green ▲ = better), so "▲ 0.4 better" on position. */
export function deltaLabel(change: number, dir: Direction, opts: { unit?: string; digits?: number; lowerIsBetter?: boolean } = {}): string {
  const digits = opts.digits ?? 1;
  const abs = Math.abs(change).toFixed(digits);
  if (dir === "flat") return `±0${opts.unit && !opts.lowerIsBetter ? ` ${opts.unit}` : ""}`;
  const arrow = dir === "up" ? "▲" : "▼";
  const unit = opts.lowerIsBetter ? (dir === "up" ? "better" : "worse") : opts.unit;
  return `${arrow} ${abs}${unit ? ` ${unit}` : ""}`;
}

export function DeltaBadge({ change, unit, digits, lowerIsBetter }: { change: number | null | undefined; unit?: string; digits?: number; lowerIsBetter?: boolean }) {
  const dir = deltaOf(change, { lowerIsBetter });
  if (dir === null || change === null || change === undefined) return null;
  return <span className={`ds-delta ds-delta--${dir}`}>{deltaLabel(change, dir, { unit, digits, lowerIsBetter })}</span>;
}

/** Inline coloured delta for tables and lists. Missing renders the dash, never a zero. */
export function DeltaText({ change, unit, digits, lowerIsBetter, className = "" }: { change: number | null | undefined; unit?: string; digits?: number; lowerIsBetter?: boolean; className?: string }) {
  const dir = deltaOf(change, { lowerIsBetter });
  if (dir === null || change === null || change === undefined) return <span className={`ds-dtext--flat ${className}`}>{DASH}</span>;
  return <span className={`ds-dtext--${dir} ${className}`}>{deltaLabel(change, dir, { unit, digits })}</span>;
}

export function KpiCard({
  label,
  icon,
  value,
  change,
  unit,
  digits,
  lowerIsBetter,
  baseline,
  title,
  pressed,
  onClick,
}: {
  label: string;
  icon: IconName;
  /** Formatted value; null renders the dash (missing, never zero). */
  value: string | null;
  change?: number | null;
  unit?: string;
  digits?: number;
  lowerIsBetter?: boolean;
  /** "vs 30.1%"; omitted when there is no previous value. */
  baseline?: string | null;
  /** Explanation lives in the tooltip, never under the number. */
  title?: string;
  /** A KPI that drives a chart is a toggle. */
  pressed?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="ds-kpi__top">
        <span className="ds-kpi__label">{label}</span>
        <span className="ds-kpi__icon" aria-hidden="true">
          <Icon name={icon} size={15} />
        </span>
      </span>
      <span className="ds-kpi__body">
        <span className={`ds-kpi__value${value === null ? " is-none" : ""}`}>{value ?? DASH}</span>
        <span className="ds-kpi__delta">
          <DeltaBadge change={change} unit={unit} digits={digits} lowerIsBetter={lowerIsBetter} />
          {baseline ? <span className="ds-kpi__baseline">{baseline}</span> : null}
        </span>
      </span>
    </>
  );
  if (onClick) {
    return (
      <button type="button" className="ds-card ds-kpi" title={title} aria-pressed={pressed ?? undefined} onClick={onClick}>
        {body}
      </button>
    );
  }
  return (
    <div className="ds-card ds-kpi" title={title}>
      {body}
    </div>
  );
}

/* Tags */

export function Tag({ tone = "neutral", children, className = "", title }: { tone?: "neutral" | "high" | "warn" | "up" | "you"; children: ReactNode; className?: string; title?: string }) {
  return (
    <span className={`ds-tag ds-tag--${tone}${className ? ` ${className}` : ""}`} title={title}>
      {children}
    </span>
  );
}

export function YouTag() {
  return <span className="ds-tag ds-tag--you">You</span>;
}

/* Buttons */

export function Button({
  children,
  onClick,
  icon,
  disabled,
  variant,
  title,
  type = "button",
  ariaLabel,
  pressed,
}: {
  children?: ReactNode;
  onClick?: () => void;
  icon?: IconName;
  disabled?: boolean;
  variant?: "ghost" | "sm" | "review";
  title?: string;
  type?: "button" | "submit";
  ariaLabel?: string;
  pressed?: boolean;
}) {
  return (
    <button
      type={type}
      className={`ds-btn${variant ? ` ds-btn--${variant}` : ""}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={pressed}
    >
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, onClick, dot, expanded, disabled }: { icon: IconName; label: string; onClick?: () => void; dot?: boolean; expanded?: boolean; disabled?: boolean }) {
  return (
    <button type="button" className="ds-btn ds-btn--icon" aria-label={label} title={label} onClick={onClick} aria-expanded={expanded} disabled={disabled}>
      <Icon name={icon} />
      {dot ? <span className="ds-dot" aria-hidden="true" /> : null}
    </button>
  );
}

export function PrimaryButton({ children, onClick, disabled, title, icon }: { children: ReactNode; onClick?: () => void; disabled?: boolean; title?: string; icon?: IconName }) {
  return (
    <button type="button" className="ds-primary" onClick={onClick} disabled={disabled} title={title}>
      {icon ? <Icon name={icon} size={15} strokeWidth={2} /> : null}
      {children}
    </button>
  );
}

/**
 * Primary CTA with the rolling label: "2 Recommendations" rolls to its payoff ("Fix 2 pages") on
 * hover/focus. Labels come from data; at zero it becomes the quiet "All caught up" state.
 */
export function PrimaryCta({ count, restLabel, rollLabel, ariaLabel, onClick }: { count: number; restLabel: string; rollLabel: string; ariaLabel: string; onClick: () => void }) {
  if (count <= 0) {
    return (
      <span className="ds-caught-up">
        <Icon name="check" size={15} strokeWidth={2} />
        All caught up
      </span>
    );
  }
  return (
    <button type="button" className="ds-cta" aria-label={ariaLabel} onClick={onClick}>
      <span className="ds-cta__count">{count}</span>
      <span className="ds-cta__roll">
        <span className="ds-cta__track">
          <span>{restLabel}</span>
          <span aria-hidden="true">{rollLabel}</span>
        </span>
      </span>
      <span className="ds-cta__arrow" aria-hidden="true" style={{ display: "flex" }}>
        <Icon name="arrowRight" size={15} strokeWidth={2} />
      </span>
    </button>
  );
}

/* Selection controls (teal = selected, everywhere) */

export interface Option<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  title?: string;
}

export function SegmentedControl<T extends string>({ options, value, onChange, label, sunken }: { options: Option<T>[]; value: T; onChange: (value: T) => void; label: string; sunken?: boolean }) {
  return (
    <div className={`ds-seg${sunken ? " ds-seg--sunken" : ""}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="ds-seg__opt"
          aria-pressed={o.value === value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => {
            if (o.value !== value) onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ChipGroup<T extends string>({ options, value, onChange, label }: { options: Option<T>[]; value: T; onChange: (value: T) => void; label: string }) {
  return (
    <div className="ds-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="ds-chip"
          aria-pressed={o.value === value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => {
            if (o.value !== value) onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Labelled switch button ("vs previous" + switch). */
export function SwitchButton({ label, on, onToggle, title }: { label: string; on: boolean; onToggle: () => void; title?: string }) {
  return (
    <button type="button" className="ds-btn ds-btn--switch" aria-pressed={on} onClick={onToggle} title={title}>
      {label}
      <span className={`ds-switch${on ? " is-on" : ""}`} aria-hidden="true">
        <span className="ds-switch__knob" />
      </span>
    </button>
  );
}

/* Menus */

export function useDismiss(open: boolean, close: () => void, ref: React.RefObject<HTMLElement | null>, trigger?: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        trigger?.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close, ref, trigger]);
}

export interface MenuItem {
  id: string;
  label: string;
  icon?: IconName;
  hint?: string | null;
  disabled?: boolean;
  checked?: boolean;
  muted?: boolean;
  divider?: boolean;
  onSelect: () => void;
}

/** Always mounted; `.is-open` toggles. Grows from its trigger; Esc and outside click close it. */
export function Menu({ items, open, onClose, id, align = "right", header }: { items: MenuItem[]; open: boolean; onClose: () => void; id: string; align?: "left" | "right"; header?: ReactNode }) {
  return (
    <div id={id} role="menu" className={`ds-menu${align === "left" ? " ds-menu--left" : ""}${open ? " is-open" : ""}`} aria-hidden={!open} inert={!open}>
      {header}
      {items.map((item) => (
        <div key={item.id}>
          {item.divider ? <div className="ds-menu__divider" role="separator" /> : null}
          <button
            type="button"
            role={item.checked !== undefined ? "menuitemradio" : "menuitem"}
            aria-checked={item.checked !== undefined ? Boolean(item.checked) : undefined}
            className={`ds-menu__item${item.muted ? " ds-menu__item--muted" : ""}`}
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
          >
            {item.icon ? <Icon name={item.icon} size={15} /> : null}
            <span className="ds-menu__label">{item.label}</span>
            {item.checked ? (
              <span className="ds-menu__check" style={{ display: "flex" }}>
                <Icon name="check" size={14} strokeWidth={2.25} />
              </span>
            ) : null}
          </button>
          {item.hint ? <span className="ds-menu__hint">{item.hint}</span> : null}
        </div>
      ))}
    </div>
  );
}

export function useMenuState() {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, wrap, trigger);
  return { open, setOpen, wrap, trigger, id, close };
}

/** "Topic  All" dropdown button with a checkable menu. */
export function DropdownSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  extra,
}: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  /** Trailing muted actions under a divider ("Manage topics…"). */
  extra?: Array<{ id: string; label: string; onSelect: () => void }>;
}) {
  const { open: mOpen, setOpen: mSetOpen, wrap: mWrap, trigger: mTrigger, id: mId, close: mClose } = useMenuState();
  const current = options.find((o) => o.value === value);
  const items: MenuItem[] = [
    ...options.map((o) => ({ id: o.value, label: o.label, disabled: o.disabled, checked: o.value === value, onSelect: () => onChange(o.value) })),
    ...(extra ?? []).map((e, i) => ({ id: `x-${e.id}`, label: e.label, muted: true, divider: i === 0, onSelect: e.onSelect })),
  ];
  return (
    <div className="ds-menu-wrap" ref={mWrap}>
      <button
        ref={mTrigger}
        type="button"
        className="ds-btn"
        aria-haspopup="menu"
        aria-expanded={mOpen}
        aria-controls={mId}
        onClick={() => mSetOpen((o) => !o)}
        aria-label={label ? undefined : `Period: ${current?.label ?? ""}`}
        style={{ fontWeight: 400 }}
      >
        {label ? <span className="ds-btn__muted">{label}</span> : null}
        {shortLabel(current?.label ?? "All")}
        <span style={{ display: "flex", color: "var(--text-3)" }}>
          <Icon name="chevronDown" size={14} strokeWidth={2} />
        </span>
      </button>
      <Menu items={items} open={mOpen} onClose={mClose} id={mId} />
    </div>
  );
}

function shortLabel(label: string): string {
  const clean = /^All\b/i.test(label) ? "All" : label.replace(/\s*\(.*\)$/, "").replace(/\s*·.*$/, "");
  return clean.length > 22 ? `${clean.slice(0, 21)}…` : clean;
}

/** The ⋯ button for rare actions. */
export function MoreMenu({ items, label = "More actions" }: { items: MenuItem[]; label?: string }) {
  const { open: mOpen, setOpen: mSetOpen, wrap: mWrap, trigger: mTrigger, id: mId, close: mClose } = useMenuState();
  if (items.length === 0) return null;
  return (
    <div className="ds-menu-wrap" ref={mWrap}>
      <button
        ref={mTrigger}
        type="button"
        className="ds-btn ds-btn--icon"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={mOpen}
        aria-controls={mId}
        onClick={() => mSetOpen((o) => !o)}
        style={{ color: "var(--text-2)" }}
      >
        <Icon name="dots" />
      </button>
      <Menu items={items} open={mOpen} onClose={mClose} id={mId} />
    </div>
  );
}

/* Lists */

export function RankedRow({
  name,
  value,
  share,
  tone = "gap",
  onClick,
  title,
}: {
  name: ReactNode;
  value: ReactNode;
  /** 0..100 width of the slim bar; null hides the bar. */
  share: number | null;
  tone?: "gap" | "neutral" | "you";
  onClick?: () => void;
  title?: string;
}) {
  const inner = (
    <>
      <span className="ds-ranked-row__top">
        <span className="ds-ranked-row__name">{name}</span>
        <span className="ds-ranked-row__value">{value}</span>
        {onClick ? <Icon name="chevronRight" size={14} /> : null}
      </span>
      {share !== null ? (
        <span className={`ds-share-bar${tone === "gap" ? "" : ` ds-share-bar--${tone}`}`}>
          <span style={{ width: `${Math.max(0, Math.min(100, share))}%` }} />
        </span>
      ) : null}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className="ds-ranked-row" onClick={onClick} title={title}>
        {inner}
      </button>
    );
  }
  return (
    <div className="ds-ranked-row" title={title}>
      {inner}
    </div>
  );
}

/* Engines */

const ENGINE_MONO: Record<string, string> = {
  chatgpt: "Ch",
  openai: "Ch",
  gemini: "Ge",
  perplexity: "Pe",
  claude: "Cl",
  anthropic: "Cl",
  google_ai_overview: "AO",
  ai_overview: "AO",
  aio: "AO",
  google_ai_mode: "AM",
  ai_mode: "AM",
  copilot: "Co",
  grok: "Gr",
  deepseek: "De",
  meta: "Me",
};

export function engineMonogram(key: string, label: string): string {
  const known = ENGINE_MONO[key.toLowerCase()];
  if (known) return known;
  const letters = label.replace(/[^A-Za-z]/g, "");
  return letters.length >= 2 ? letters[0].toUpperCase() + letters[1].toLowerCase() : letters.toUpperCase() || "?";
}

export function EngineMark({ engine, label }: { engine: string; label: string }) {
  return (
    <span className="ds-engine-mark" aria-hidden="true">
      {engineMonogram(engine, label)}
    </span>
  );
}

export function EngineRow({
  engine,
  label,
  value,
  change,
  dropping,
  missingLabel,
  title,
}: {
  engine: string;
  label: string;
  /** 0..100, null = not measured (shows the status word, no track fill). */
  value: number | null;
  change?: number | null;
  dropping?: boolean;
  missingLabel?: string;
  title?: string;
}) {
  return (
    <div className="ds-engine" title={title}>
      <div className="ds-engine__top">
        <EngineMark engine={engine} label={label} />
        <span className="ds-engine__name">
          {label}
          {dropping ? <span className="ds-tag ds-tag--warn">Dropping</span> : null}
        </span>
        {value === null ? <span className="ds-engine__value is-none">{missingLabel ?? "No data"}</span> : <span className="ds-engine__value">{formatPct(value, 0)}</span>}
        <span className="ds-engine__delta">{value === null ? null : <DeltaText change={change ?? null} />}</span>
      </div>
      <div className="ds-track" aria-hidden="true">
        {value !== null ? <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /> : null}
      </div>
    </div>
  );
}

/* States */

export function EmptyState({ title, children, action, icon, size = "card" }: { title: string; children?: ReactNode; action?: ReactNode; icon?: IconName; size?: "card" | "center" | "page" }) {
  return (
    <div className={`ds-empty${size === "card" ? "" : ` ds-empty--${size}`}`}>
      {icon ? (
        <span className="ds-empty__icon" aria-hidden="true">
          <Icon name={icon} size={18} />
        </span>
      ) : null}
      <span className="ds-empty__title">{title}</span>
      {children ? <span>{children}</span> : null}
      {action ?? null}
    </div>
  );
}

export function Skeleton({ width = "100%", height = 14, style }: { width?: number | string; height?: number; style?: CSSProperties }) {
  return <span className="ds-skel" style={{ width, height, ...style }} aria-hidden="true" />;
}

/** Inline 6px bar inside a table cell, with the value beside it. */
export function BarCell({ value, you, display }: { value: number | null; you?: boolean; display?: string }) {
  if (value === null) return <span className="ds-dtext--flat">{DASH}</span>;
  return (
    <div className="ds-barcell">
      <div className={`ds-bar${you ? " is-you" : ""}`} aria-hidden="true">
        <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
      <span className="ds-barcell__val">{display ?? `${Math.round(value)}%`}</span>
    </div>
  );
}

/* Formatting */

/** 34.2 → "34.2%"; a trailing ".0" is dropped. */
export function formatPct(value: number, digits = 1): string {
  const fixed = value.toFixed(digits);
  return `${fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed}%`;
}

export function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  const last = n % 10;
  return `${n}${last === 1 ? "st" : last === 2 ? "nd" : last === 3 ? "rd" : "th"}`;
}

export function timeAgo(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return null;
  const mins = Math.max(1, Math.round((Date.now() - then) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function shortDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

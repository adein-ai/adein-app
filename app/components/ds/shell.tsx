"use client";

import { PlanStatusMini, type PlanStatusAccess } from "./PlanStatusCard";
import { Icon, type IconName } from "@/app/components/ds/Icon";
import { OrbitMark } from "@/app/components/OrbitMark";
import {
  DropdownSelect,
  Menu,
  SwitchButton,
  timeAgo,
  useMenuState,
  type MenuItem,
  type Option,
} from "@/app/components/ds/ui";
import { apiFetch } from "@/lib/auth-client";
import { useDashTheme } from "@/app/components/dashboard/ThemeProvider";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

/*
 * App shell from the approved Overview: sidebar (logo, workspace switcher, Monitor / Improve /
 * Measure, Settings + Upgrade at the foot), the wallpaper behind the main area only, the two-row
 * page header, and the ⌘K command palette.
 */

/* Wallpaper */

export function Wallpaper() {
  const uid = useId().replace(/:/g, "");
  return (
    <svg className="ds-wall" aria-hidden="true" width="100%" height="100%" viewBox="0 0 1200 2000" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id={`${uid}t`} cx="12%" cy="0%" r="55%">
          <stop offset="0" stopColor="var(--teal)" stopOpacity="0.13" />
          <stop offset="1" stopColor="var(--teal)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}s`} cx="70%" cy="110%" r="85%">
          <stop offset="0" stopColor="var(--wall-sand)" stopOpacity="0.09" />
          <stop offset="0.45" stopColor="var(--wall-sand)" stopOpacity="0.04" />
          <stop offset="1" stopColor="var(--wall-sand)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}d`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--wall-sand)" stopOpacity="0" />
          <stop offset="0.35" stopColor="var(--wall-sand)" stopOpacity="0.025" />
          <stop offset="1" stopColor="var(--wall-sand)" stopOpacity="0.045" />
        </linearGradient>
        <filter id={`${uid}g`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>
      <rect width="1200" height="2000" fill={`url(#${uid}t)`} />
      <rect width="1200" height="2000" fill={`url(#${uid}s)`} />
      <path d="M0 1380 C 240 1310 430 1440 690 1370 S 1060 1290 1200 1340 L1200 2000 L0 2000 Z" fill={`url(#${uid}d)`} />
      <path d="M0 1560 C 220 1500 520 1610 780 1540 S 1100 1480 1200 1520 L1200 2000 L0 2000 Z" fill={`url(#${uid}d)`} />
      <path d="M0 1740 C 330 1680 590 1780 880 1720 S 1130 1700 1200 1715 L1200 2000 L0 2000 Z" fill={`url(#${uid}d)`} />
      <path d="M0 260 C 280 200 520 300 820 240 S 1100 190 1200 220" fill="none" stroke="var(--teal)" strokeOpacity="0.06" strokeWidth="1" />
      <path d="M0 300 C 300 240 560 340 860 280 S 1120 230 1200 260" fill="none" stroke="var(--teal)" strokeOpacity="0.04" strokeWidth="1" />
      <rect width="1200" height="2000" filter={`url(#${uid}g)`} style={{ opacity: "var(--wall-grain)" }} />
    </svg>
  );
}

/* Navigation model */

export interface NavTarget {
  hub: string;
  tab?: string;
}

export interface NavEntry extends NavTarget {
  id: string;
  label: string;
  icon: IconName;
}

export const NAV_GROUPS: Array<{ id: string; title: string; items: NavEntry[] }> = [
  {
    id: "monitor",
    title: "Monitor",
    items: [
      { id: "overview", label: "Overview", icon: "overview", hub: "overview" },
      { id: "visibility", label: "Visibility", icon: "eye", hub: "insights", tab: "visibility" },
      { id: "prompts", label: "Prompts", icon: "message", hub: "actions", tab: "prompts" },
      { id: "competitors", label: "Competitors", icon: "users", hub: "insights", tab: "competitors" },
      { id: "mentions", label: "Mentions", icon: "at", hub: "insights", tab: "mentions" },
      { id: "sources", label: "Sources", icon: "link", hub: "insights", tab: "sources" },
    ],
  },
  {
    id: "improve",
    title: "Improve",
    items: [
      { id: "recommendations", label: "Recommendations", icon: "bulb", hub: "actions", tab: "recommendations" },
      { id: "tasks", label: "Tasks", icon: "tasks", hub: "actions", tab: "tasks" },
      { id: "site-health", label: "Site health", icon: "pulse", hub: "actions", tab: "site-health" },
    ],
  },
  {
    id: "measure",
    title: "Measure",
    items: [{ id: "traffic", label: "AI traffic", icon: "trend", hub: "insights", tab: "traffic" }],
  },
];

export const NAV_SETTINGS: NavEntry = { id: "settings", label: "Settings", icon: "settings", hub: "workspace" };

export function isNavActive(entry: NavTarget, hub: string, tab: string): boolean {
  if (entry.hub !== hub) return false;
  return entry.tab ? entry.tab === tab : true;
}

/* Sidebar */

export function AppSidebar({
  hub,
  tab,
  onGo,
  brandName,
  userEmail,
  plan,
  recommendationCount,
  collapsed,
  onToggleCollapse,
  onUpgrade,
  onProfile,
  onLogout,
  planStatus = null,
}: {
  hub: string;
  tab: string;
  onGo: (target: NavTarget) => void;
  brandName: string;
  userEmail: string;
  plan: string;
  /** Open recommendations; null while unknown (no badge). */
  recommendationCount: number | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onUpgrade: () => void;
  onProfile: () => void;
  onLogout: () => void;
  /** Free trial / inactive subscription: replaces "Upgrade plan" with the trial status. Null when the plan is active. */
  planStatus?: PlanStatusAccess | null;
}) {
  const { open: wsOpen, setOpen: wsSetOpen, wrap: wsWrap, trigger: wsTrigger, id: wsId, close: wsClose } = useMenuState();
  const brand = brandName.trim() || "Your brand";
  const planLabel = `${plan === "pro" ? "Pro" : plan === "standard" ? "Standard" : plan.charAt(0).toUpperCase() + plan.slice(1)} plan`;

  const wsItems: MenuItem[] = [
    { id: "brand", label: brand, checked: true, onSelect: () => onGo({ hub: "workspace", tab: "brand" }) },
    { id: "profile", label: "My profile", icon: "user", divider: true, onSelect: onProfile },
    { id: "settings", label: "Settings", icon: "settings", onSelect: () => onGo({ hub: "workspace" }) },
    { id: "logout", label: "Log out", icon: "logout", onSelect: onLogout },
  ];

  const item = (entry: NavEntry) => {
    const active = isNavActive(entry, hub, tab);
    const badge = entry.id === "recommendations" && recommendationCount !== null && recommendationCount > 0 ? recommendationCount : null;
    return (
      <button
        key={entry.id}
        type="button"
        className="ds-nav-item"
        aria-current={active ? "page" : undefined}
        title={collapsed ? entry.label : undefined}
        aria-label={collapsed ? entry.label : undefined}
        onClick={() => onGo(entry)}
      >
        <Icon name={entry.icon} />
        <span className="ds-nav-item__label">{entry.label}</span>
        {badge !== null ? <span className="ds-nav-badge">{badge}</span> : null}
      </button>
    );
  };

  return (
    <aside className={`ds-sidebar${collapsed ? " is-collapsed" : ""}`}>
      <div className="ds-logo-row">
        <button type="button" className="ds-logo" onClick={() => onGo({ hub: "overview" })} aria-label="Adein, go to Overview">
          <OrbitMark size={26} />
          <span className="ds-logo__name">Adein</span>
        </button>
        <button type="button" className="ds-collapse" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={onToggleCollapse}>
          <Icon name="sidebar" />
        </button>
      </div>

      <div className="ds-workspace-wrap" ref={wsWrap}>
        <button
          ref={wsTrigger}
          type="button"
          className="ds-workspace"
          aria-haspopup="menu"
          aria-expanded={wsOpen}
          aria-controls={wsId}
          title={userEmail || brand}
          onClick={() => wsSetOpen((o) => !o)}
        >
          <span className="ds-workspace__text">
            <span className="ds-workspace__name">{brand}</span>
            <span className="ds-workspace__plan">{planLabel}</span>
          </span>
          <span style={{ display: "flex", color: "var(--text-3)" }}>
            <Icon name="updown" />
          </span>
        </button>
        <Menu items={wsItems} open={wsOpen} onClose={wsClose} id={wsId} header={userEmail ? <div className="ds-menu__meta">{userEmail}</div> : null} />
      </div>

      <nav className="ds-nav" aria-label="Main">
        {NAV_GROUPS.map((group) => (
          <div key={group.id} className="ds-nav-group">
            <span className="ds-nav-group__title">{group.title}</span>
            {group.items.map(item)}
          </div>
        ))}
      </nav>

      <div className="ds-nav-foot">
        {item(NAV_SETTINGS)}
        {planStatus ? (
          <PlanStatusMini access={planStatus} collapsed={collapsed} onUpgrade={onUpgrade} />
        ) : plan !== "pro" ? (
          <button type="button" className="ds-nav-item" onClick={onUpgrade} title={collapsed ? "Upgrade plan" : undefined} aria-label={collapsed ? "Upgrade plan" : undefined}>
            <Icon name="upgrade" />
            <span className="ds-nav-item__label">Upgrade plan</span>
          </button>
        ) : null}
      </div>
    </aside>
  );
}

/* Notifications */

interface NotificationItem {
  type: string;
  title: string;
  at: string;
  href: string;
}

const NOTIF_ICON: Record<string, IconName> = {
  recommendation: "bulb",
  scan: "eye",
  task: "tasks",
  discovery: "search",
};

export function useNotifications(workspaceKey: string) {
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [error, setError] = useState(false);
  const [lastSeen, setLastSeen] = useState(0);
  const seenKey = `adein:notif-seen:${workspaceKey || "ws"}`;

  const load = useCallback(async () => {
    try {
      const res = await apiFetch("/api/workspace/notifications");
      if (!res.ok) throw new Error("status");
      const json = await res.json();
      setItems((json.notifications ?? []) as NotificationItem[]);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    try {
      setLastSeen(Number(window.localStorage.getItem(seenKey) ?? 0) || 0);
    } catch {
      setLastSeen(0);
    }
    void load();
    const t = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(t);
  }, [load, seenKey]);

  const markSeen = useCallback(() => {
    const now = Date.now();
    setLastSeen(now);
    try {
      window.localStorage.setItem(seenKey, String(now));
    } catch {
      // per-browser convenience only
    }
    window.dispatchEvent(new CustomEvent("adein:notifications-seen", { detail: now }));
  }, [seenKey]);

  // Every copy of this hook (header bell, Overview activity) shares one "seen" time.
  useEffect(() => {
    const onSeen = (e: Event) => setLastSeen((e as CustomEvent<number>).detail);
    window.addEventListener("adein:notifications-seen", onSeen);
    return () => window.removeEventListener("adein:notifications-seen", onSeen);
  }, []);

  const unread = (items ?? []).filter((i) => new Date(i.at).getTime() > lastSeen).length;
  return { items, error, unread, lastSeen, markSeen, reload: load };
}

export function NotificationButton({ workspaceKey }: { workspaceKey: string }) {
  const { items, unread, markSeen } = useNotifications(workspaceKey);
  const { open: mOpen, setOpen: mSetOpen, wrap: mWrap, trigger: mTrigger, id: mId, close: mClose } = useMenuState();

  useEffect(() => {
    const onOpen = () => {
      mSetOpen(true);
      markSeen();
    };
    window.addEventListener("adein:open-notifications", onOpen);
    return () => window.removeEventListener("adein:open-notifications", onOpen);
  }, [mSetOpen, markSeen]);

  const list = items ?? [];
  return (
    <div className="ds-menu-wrap" ref={mWrap}>
      <button
        ref={mTrigger}
        type="button"
        className="ds-btn ds-btn--icon"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        title="Notifications"
        aria-haspopup="menu"
        aria-expanded={mOpen}
        aria-controls={mId}
        onClick={() => {
          mSetOpen((o) => !o);
          markSeen();
        }}
      >
        <Icon name="bell" />
        {unread > 0 ? <span className="ds-dot" aria-hidden="true" /> : null}
      </button>
      <div id={mId} role="menu" className={`ds-menu${mOpen ? " is-open" : ""}`} aria-hidden={!mOpen} inert={!mOpen} style={{ width: 300 }}>
        <div className="ds-menu__section">Notifications</div>
        {list.length === 0 ? (
          <div className="ds-menu__meta">{items === null ? "Loading" : "Nothing new"}</div>
        ) : (
          list.slice(0, 8).map((n, i) => (
            <a key={i} href={n.href} role="menuitem" className="ds-menu__item" onClick={() => mClose()} style={{ height: "auto", padding: "8px 10px", alignItems: "flex-start" }}>
              <Icon name={NOTIF_ICON[n.type] ?? "bell"} size={15} />
              <span className="ds-menu__label" style={{ whiteSpace: "normal" }}>
                {n.title}
                <span className="ds-cell-sub">{timeAgo(n.at)}</span>
              </span>
            </a>
          ))
        )}
      </div>
    </div>
  );
}

/* Theme toggle (dark is the default; the choice is remembered per browser). */

function ThemeButton() {
  const { theme, toggleTheme } = useDashTheme();
  const label = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  return (
    <button type="button" className="ds-btn ds-btn--icon" aria-label={label} title={label} onClick={toggleTheme}>
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}

/* Page header */

export type PeriodControl =
  | { kind: "fixed"; label: string; title?: string }
  | {
      kind: "select";
      value: string;
      options: Option<string>[];
      onChange: (value: string) => void;
      /** Adds "Custom range…" to the menu; dates are YYYY-MM-DD, `to` inclusive. */
      custom?: { from: string; to: string; maxDays: number; onApply: (from: string, to: string) => void };
    };

export interface HeaderFilter {
  id: string;
  label: string;
  value: string;
  options: Option<string>[];
  onChange: (value: string) => void;
  extra?: Array<{ id: string; label: string; onSelect: () => void }>;
}

export function PageHeader({
  title,
  workspaceKey,
  primary,
  period,
  engines,
  filters = [],
  compare,
  controls,
}: {
  title: string;
  /** Kept for callers; the header no longer shows a freshness line. */
  updatedAt?: string | null;
  workspaceKey: string;
  /** The page's one primary action (optional). */
  primary?: ReactNode;
  period?: PeriodControl | null;
  engines?: { value: string; options: Option<string>[]; onChange: (value: string) => void } | null;
  filters?: HeaderFilter[];
  compare?: { on: boolean; onToggle: () => void } | null;
  /** Kept for callers; the header no longer shows a ⋯ menu. */
  menu?: MenuItem[];
  /** Extra controls on the left of the controls row, for pages whose filters are their own. */
  controls?: ReactNode;
}) {
  const hasFilters = Boolean(period || (engines && engines.options.length > 1) || filters.length > 0 || compare || controls);
  const hasControls = hasFilters;
  return (
    <header className="ds-header">
      <div className="ds-header__title">
        <h1>{title}</h1>
        <div className="ds-header__actions">
          <ThemeButton />
          <NotificationButton workspaceKey={workspaceKey} />
          {primary ?? null}
        </div>
      </div>
      {hasControls ? (
        <div className="ds-header__controls">
          <div className="ds-header__left">
            {period ? (
              period.kind === "fixed" ? (
                // The plan sets the window; shown as the same dropdown, with its one choice.
                <DropdownSelect label="" value="fixed" options={[{ value: "fixed", label: period.label }]} onChange={() => {}} />
              ) : (
                <PeriodSelect period={period} />
              )
            ) : null}
            {engines && engines.options.length > 1 ? (
              <>
                {period ? <span className="ds-vdivider" aria-hidden="true" /> : null}
                <DropdownSelect label="Engine" value={engines.value} options={engines.options} onChange={engines.onChange} />
              </>
            ) : null}
            {controls ?? null}
          </div>
          <div className="ds-header__right">
            {filters.map((f) => (
              <DropdownSelect key={f.id} label={f.label} value={f.value} options={f.options} onChange={f.onChange} extra={f.extra} />
            ))}
            {compare ? <SwitchButton label="vs previous" on={compare.on} onToggle={compare.onToggle} title="Show changes against the previous period" /> : null}
          </div>
        </div>
      ) : null}
    </header>
  );
}

/* Period menu with an optional custom range */

/** YYYY-MM-DD in the viewer's own calendar, so "today" is their today. */
function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function PeriodSelect({ period }: { period: Extract<PeriodControl, { kind: "select" }> }) {
  const [editing, setEditing] = useState(false);
  const today = isoDay(new Date());
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const custom = period.custom;
  const open = () => {
    setFrom(custom?.from || isoDay(new Date(Date.now() - 29 * 86_400_000)));
    setTo(custom?.to || today);
    setEditing(true);
  };
  const days = from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1 : 0;
  const problem = !from || !to ? "Pick both dates" : days < 1 ? "The start is after the end" : custom && days > custom.maxDays ? `At most ${custom.maxDays} days` : null;
  return (
    <div className="ds-period-wrap">
      <DropdownSelect
        label=""
        value={period.value}
        options={period.options}
        onChange={period.onChange}
        extra={custom ? [{ id: "custom", label: "Custom range…", onSelect: open }] : undefined}
      />
      {editing && custom ? (
        <div className="ds-range" role="dialog" aria-label="Custom range">
          <label className="ds-range__field">
            <span>From</span>
            <input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="ds-range__field">
            <span>To</span>
            <input type="date" value={to} min={from || undefined} max={today} onChange={(e) => setTo(e.target.value)} />
          </label>
          {problem ? <p className="ds-range__note">{problem}</p> : null}
          <div className="ds-range__actions">
            <button type="button" className="ds-btn" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="ds-primary"
              disabled={Boolean(problem)}
              onClick={() => {
                custom.onApply(from, to);
                setEditing(false);
              }}
            >
              Apply
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* Command palette (⌘K) */

export interface PaletteAction {
  id: string;
  label: string;
  icon: IconName;
  hint?: string;
  section: "Actions" | "Jump to";
  run: () => void;
}

export function CommandPalette({ actions }: { actions: PaletteAction[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => {
          if (!o) returnFocus.current = document.activeElement as HTMLElement | null;
          return !o;
        });
        setQuery("");
        setActive(0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
    else returnFocus.current?.focus?.();
  }, [open]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? actions.filter((a) => a.label.toLowerCase().includes(q)) : actions;
  }, [actions, query]);

  if (!open) return null;
  const run = (a: PaletteAction | undefined) => {
    if (!a) return;
    setOpen(false);
    a.run();
  };
  let lastSection = "";
  return (
    <div className="ds-palette">
      <button type="button" className="ds-palette__scrim" aria-label="Close command palette" onClick={() => setOpen(false)} />
      <div className="ds-palette__dialog" role="dialog" aria-modal="true" aria-label="Command palette">
        <label className="ds-palette__search">
          <Icon name="search" size={18} />
          <span className="ds-sr">Search</span>
          <input
            ref={input}
            value={query}
            placeholder="Search pages and actions…"
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => Math.max(0, Math.min(shown.length - 1, i + 1)));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                run(shown[active]);
              }
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls="ds-palette-list"
            aria-activedescendant={shown[active] ? `ds-pal-${shown[active].id}` : undefined}
          />
          <kbd className="ds-kbd">esc</kbd>
        </label>
        <div className="ds-palette__list" id="ds-palette-list" role="listbox">
          {shown.length === 0 ? <div className="ds-menu__meta">No match</div> : null}
          {shown.map((a, i) => {
            const head = a.section !== lastSection ? a.section : null;
            lastSection = a.section;
            return (
              <div key={a.id}>
                {head ? <div className="ds-menu__section">{head}</div> : null}
                <button
                  id={`ds-pal-${a.id}`}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  className={`ds-palette__item${i === active ? " is-active" : ""}`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => run(a)}
                >
                  <Icon name={a.icon} />
                  <span style={{ flex: 1 }}>{a.label}</span>
                  {i === active ? <kbd className="ds-kbd">↵</kbd> : a.hint ? <span className="ds-palette__hint">{a.hint}</span> : null}
                </button>
              </div>
            );
          })}
        </div>
        <div className="ds-palette__foot">
          <span>↑↓ to move</span>
          <span>↵ to open</span>
          <span style={{ marginLeft: "auto" }}>esc to close</span>
        </div>
      </div>
    </div>
  );
}

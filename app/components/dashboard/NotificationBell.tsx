"use client";

import { apiFetch } from "@/lib/auth-client";
import { useCallback, useEffect, useRef, useState } from "react";

interface Item {
  type: string;
  title: string;
  at: string;
  href: string;
}

const ICON: Record<string, string> = {
  recommendation: "ti-bulb",
  scan: "ti-eye",
  task: "ti-checkbox",
  discovery: "ti-search",
};

export function NotificationBell({ workspaceKey }: { workspaceKey: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const seenKey = `cleraeo:notif-seen:${workspaceKey || "ws"}`;

  const load = useCallback(async () => {
    try {
      const res = await apiFetch("/api/workspace/notifications");
      const json = await res.json();
      const list = (json.notifications ?? []) as Item[];
      setItems(list);
      const lastSeen = Number(localStorage.getItem(seenKey) ?? 0);
      setUnread(list.filter((i) => new Date(i.at).getTime() > lastSeen).length);
    } catch {
      // ignore
    }
  }, [seenKey]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(t);
  }, [load]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  // The Overview activity strip's "See all notifications" opens the panel.
  useEffect(() => {
    function onOpenRequest() {
      setOpen(true);
      localStorage.setItem(seenKey, String(Date.now()));
      setUnread(0);
    }
    window.addEventListener("cleraeo:open-notifications", onOpenRequest);
    return () =>
      window.removeEventListener("cleraeo:open-notifications", onOpenRequest);
  }, [seenKey]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      localStorage.setItem(seenKey, String(Date.now()));
      setUnread(0);
    }
  }

  return (
    <div className="dash-bell-wrap" ref={ref}>
      <button type="button" className="dash-bell" aria-label="Notifications" onClick={toggle}>
        <i className="ti ti-bell" aria-hidden="true" />
        {unread > 0 ? <span className="dash-bell-dot">{unread > 9 ? "9+" : unread}</span> : null}
      </button>
      {open ? (
        <div className="dash-bell-panel">
          <div className="dash-bell-head">Notifications</div>
          {items.length === 0 ? (
            <p className="dash-bell-empty">Nothing new right now.</p>
          ) : (
            items.map((it, i) => (
              <a key={i} href={it.href} className="dash-bell-item" onClick={() => setOpen(false)}>
                <i className={`ti ${ICON[it.type] ?? "ti-point"}`} aria-hidden="true" />
                <span className="dash-bell-title">{it.title}</span>
                <span className="dash-bell-at">{new Date(it.at).toLocaleDateString()}</span>
              </a>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  action: string;
  payload?: Record<string, unknown>;
  label: string;
  /** Shown in a confirm dialog before firing; use for anything that spends or deletes. */
  confirm?: string;
  variant?: "primary" | "danger" | "default";
  disabled?: boolean;
}

/** One button, one POST to /api/admin/actions, then a server refresh. Result text shows inline. */
export function AdminAction({ action, payload, label, confirm: confirmText, variant = "default", disabled }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  async function fire() {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/admin/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...payload }) });
      const body = (await res.json().catch(() => ({ ok: false, message: `HTTP ${res.status}` }))) as { ok: boolean; message: string };
      setMsg({ text: body.message, bad: !body.ok });
      if (body.ok) router.refresh();
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "Request failed", bad: true });
    } finally { setBusy(false); }
  }
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
      <button type="button" className={`adm-btn ${variant === "default" ? "" : variant}`} onClick={fire} disabled={busy || disabled}>{busy ? "…" : label}</button>
      {msg && <span className={`adm-msg ${msg.bad ? "bad" : ""}`}>{msg.text}</span>}
    </span>
  );
}

/** Cap editor: number input + Save. Empty saves as "no cap". */
export function CapEditor({ workspaceId, current }: { workspaceId: string; current: number | null }) {
  const router = useRouter();
  const [value, setValue] = useState(current === null ? "" : String(current));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  async function save() {
    setBusy(true); setMsg(null);
    const res = await fetch("/api/admin/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "brand.cap", workspaceId, capUsd: value.trim() === "" ? null : Number(value) }) });
    const body = (await res.json().catch(() => ({ ok: false, message: `HTTP ${res.status}` }))) as { ok: boolean; message: string };
    setMsg({ text: body.message, bad: !body.ok });
    if (body.ok) router.refresh();
    setBusy(false);
  }
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
      <span className="adm-actions">
        <input className="adm-input" inputMode="decimal" placeholder="no cap" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Spend cap in USD" />
        <button type="button" className="adm-btn" onClick={save} disabled={busy}>Save cap</button>
      </span>
      {msg && <span className={`adm-msg ${msg.bad ? "bad" : ""}`}>{msg.text}</span>}
    </span>
  );
}

/** Market editor: two-letter code + Save. */
export function MarketEditor({ workspaceId, current }: { workspaceId: string; current: string }) {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  async function save() {
    setBusy(true); setMsg(null);
    const res = await fetch("/api/admin/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "brand.market", workspaceId, market: value }) });
    const body = (await res.json().catch(() => ({ ok: false, message: `HTTP ${res.status}` }))) as { ok: boolean; message: string };
    setMsg({ text: body.message, bad: !body.ok });
    if (body.ok) router.refresh();
    setBusy(false);
  }
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
      <span className="adm-actions">
        <input className="adm-input" style={{ width: 50 }} maxLength={2} value={value} onChange={(e) => setValue(e.target.value.toUpperCase())} aria-label="Market" />
        <button type="button" className="adm-btn" onClick={save} disabled={busy || value === current}>Save</button>
      </span>
      {msg && <span className={`adm-msg ${msg.bad ? "bad" : ""}`}>{msg.text}</span>}
    </span>
  );
}

export function PrintButton() {
  return <button type="button" className="adm-btn primary" onClick={() => window.print()}>Save as PDF</button>;
}

"use client";

import { apiFetch } from "@/lib/auth-client";
import { useCallback, useEffect, useState } from "react";

/* Team, redesigned per docs/Dashboard Redesign/CHANGES.md, Section — Settings, S.3 Team.
   V1 is one seat per workspace. "Everyone with access to this workspace" replaces the old
   "...to dot-key": workspace.team returns only workspaceSlug, no display name, so the copy
   is name-agnostic rather than promising a field the API doesn't have. */

interface Member {
  userId: string;
  role: string;
  joinedAt: string;
  isYou: boolean;
  email: string | null;
}

interface TeamPayload {
  plan: string;
  members: Member[];
  seatsUsed: number;
  seatLimit: number;
  invitesAvailable: boolean;
}

function shortDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function TeamPanel() {
  const [data, setData] = useState<TeamPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async () => {
    setError(false);
    try {
      const res = await apiFetch("/api/workspace/team");
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) {
        setError(true);
        return;
      }
      setData(json as TeamPayload);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, attempt]);

  if (loading) {
    return (
      <section className="rd-s" aria-label="Members">
        <div className="rd-sh"><div><h2>Members</h2></div></div>
        <div className="rd-cd" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }} aria-busy="true">
          <span className="rd-sk" style={{ width: "40%" }} />
          <span className="rd-sk" style={{ width: "60%" }} />
        </div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="rd-s" aria-label="Members">
        <div className="rd-sh"><div><h2>Members</h2></div></div>
        <div className="rd-cd rd-err">
          <span>Team couldn&apos;t load.</span>
          <button type="button" className="rd-btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      </section>
    );
  }

  const pct = data.seatLimit > 0 ? Math.min(100, (data.seatsUsed / data.seatLimit) * 100) : 0;
  // A full meter here is not a warning: V1 is a hard 1-seat plan, so "1 of 1" is the
  // permanent, expected state for every workspace, unlike a usage quota that can run out.

  return (
    <>
      <section className="rd-s" aria-label="Members">
        <div className="rd-sh st-team-sh">
          <div>
            <h2>Members</h2>
          </div>
          <span className="st-add-wrap">
            <button
              type="button"
              className="st-add"
              aria-disabled={!data.invitesAvailable}
              aria-describedby={data.invitesAvailable ? undefined : "st-add-note"}
            >
              <span aria-hidden="true">+</span> Add member
            </button>
            {!data.invitesAvailable ? (
              <span id="st-add-note" role="tooltip" className="st-add-tip">Invites arrive with the Studio and Agency plans.</span>
            ) : null}
          </span>
        </div>
        <div className="rd-cd">
          <div className="st-seat">
            <div className="st-seat-head">
              <span>{data.seatsUsed} of {data.seatLimit} {data.seatLimit === 1 ? "seat" : "seats"} in use</span>
            </div>
            <div className="rd-bar">
              <i style={{ width: `${pct}%` }} />
            </div>
          </div>
          {data.members.length === 0 ? (
            <p className="rd-empty">No members recorded for this workspace yet.</p>
          ) : (
            data.members.map((member) => (
              <div key={member.userId} className="st-mrow">
                <span className="st-avatar" aria-hidden="true">{(member.email ?? "?").slice(0, 1).toUpperCase()}</span>
                <span className="st-mmain">
                  <span className="st-mname">
                    {member.email ?? "Workspace member"}
                    {member.isYou ? <span className="st-you">You</span> : null}
                  </span>
                  {member.joinedAt ? <span className="st-mmeta">Joined {shortDate(member.joinedAt)}</span> : null}
                </span>
                <span className="st-mrole">{member.role}</span>
              </div>
            ))
          )}
        </div>
      </section>

    </>
  );
}

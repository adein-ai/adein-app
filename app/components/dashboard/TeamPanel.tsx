"use client";

import { apiFetch } from "@/lib/auth-client";
import { useEffect, useState } from "react";

/* Team — V1 is one seat per workspace. Rather than a "coming soon" stub,
   show the real membership and say plainly what does and doesn't exist. */

interface Member {
  userId: string;
  role: string;
  joinedAt: string;
  isYou: boolean;
  email: string | null;
}

interface TeamPayload {
  workspaceSlug: string | null;
  plan: string;
  members: Member[];
  seatsUsed: number;
  seatLimit: number;
  invitesAvailable: boolean;
}

export function TeamPanel() {
  const [data, setData] = useState<TeamPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch("/api/workspace/team");
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Could not load team");
        setData(json as TeamPayload);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load team");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Team</h1>
        <p className="dash-page-sub">Who can see and act on this workspace.</p>
      </header>

      {error ? <p className="dash-prompts-error">{error}</p> : null}
      {loading ? <p className="dash-page-sub">Loading…</p> : null}

      {data ? (
        <>
          <div className="cb-verdict">
            <div className="cb-verdict-main">
              <span className="cb-verdict-rank">
                {data.seatsUsed}
                <span className="br-verdict-denom">/{data.seatLimit}</span>
              </span>
              <span className="cb-verdict-copy">
                {data.seatsUsed === 1 ? "seat" : "seats"} in use
                {data.seatsUsed >= data.seatLimit
                  ? data.seatLimit === 1
                    ? " — this workspace is single-seat on your plan. Studio and Agency plans add shared access."
                    : " — every seat on your plan is taken."
                  : " in this workspace."}
              </span>
            </div>
          </div>

          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Members</div>
                <div className="dash-card-sub">
                  Everyone with access to {data.workspaceSlug ?? "this workspace"}
                </div>
              </div>
            </div>
            {data.members.length === 0 ? (
              <p className="dash-page-sub">
                No members recorded for this workspace yet.
              </p>
            ) : null}
            <ul className="tm-list">
              {data.members.map((member) => (
                <li key={member.userId} className="tm-row">
                  <span className="tm-avatar" aria-hidden="true">
                    {(member.email ?? "?").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="tm-main">
                    <span className="tm-name">
                      {member.email ?? "Workspace member"}
                      {member.isYou ? <span className="tm-you">you</span> : null}
                    </span>
                    {member.joinedAt ? (
                      <span className="tm-meta">
                        Joined {new Date(member.joinedAt).toLocaleDateString()}
                      </span>
                    ) : null}
                  </span>
                  <span className="tm-role">{member.role}</span>
                </li>
              ))}
            </ul>
          </div>

          {!data.invitesAvailable ? (
            <div className="dash-card">
              <div className="dash-card-title">Inviting teammates</div>
              <p className="dash-page-sub">
                Not available yet — invites need email delivery, which ships with
                the Studio and Agency plans alongside roles (owner, editor,
                viewer) and multi-brand workspaces. Until then, one login per
                workspace.
              </p>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

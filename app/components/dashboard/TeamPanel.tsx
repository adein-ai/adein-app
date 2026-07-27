"use client";

export function TeamPanel() {
  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Team</h1>
        <p className="dash-page-sub">Invite teammates to your workspace.</p>
      </header>
      <div className="dash-card">
        <div className="dash-empty-state">
          <i className="ti ti-users-group" aria-hidden="true" style={{ fontSize: 28, color: "var(--ink-400)" }} />
          <div className="dash-card-title" style={{ marginTop: 8 }}>Team invites are coming soon</div>
          <p className="dash-page-sub">
            V1 is single-seat per workspace. Shared access and roles arrive with
            the Studio and Agency plans.
          </p>
        </div>
      </div>
    </div>
  );
}

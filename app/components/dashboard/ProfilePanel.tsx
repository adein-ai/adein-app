"use client";

import { getSupabaseBrowser } from "@/lib/supabase/browser";
import { useState } from "react";

/*
 * My profile: who you are, change email, change password, delete account.
 * Email and password changes use Supabase's own flows (an emailed confirmation link for a new
 * address; the current password checked before a new one is set). Account deletion is not
 * switched on yet: the workspace rule for what happens to brands and scan history is still
 * to be decided, so the section is shown honestly as unavailable.
 */

interface ProfilePanelProps {
  brandName: string;
  plan: string;
  userEmail: string;
}

type Notice = { tone: "ok" | "err"; text: string } | null;

const MIN_PASSWORD = 8;

export function ProfilePanel({ brandName, plan, userEmail }: ProfilePanelProps) {
  const planLabel = plan ? `${plan.charAt(0).toUpperCase()}${plan.slice(1)} plan` : "No plan";

  const [newEmail, setNewEmail] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState<Notice>(null);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwNotice, setPwNotice] = useState<Notice>(null);

  async function changeEmail(e: React.FormEvent) {
    e.preventDefault();
    const next = newEmail.trim();
    if (!/^\S+@\S+\.\S+$/.test(next)) {
      setEmailNotice({ tone: "err", text: "Enter a valid email address." });
      return;
    }
    if (next.toLowerCase() === userEmail.toLowerCase()) {
      setEmailNotice({ tone: "err", text: "That is already your email." });
      return;
    }
    setEmailBusy(true);
    setEmailNotice(null);
    try {
      const { error } = await getSupabaseBrowser().auth.updateUser({ email: next });
      if (error) throw error;
      setEmailNotice({
        tone: "ok",
        text: `We sent a confirmation link to ${next}. Your sign-in changes after you click it.`,
      });
      setNewEmail("");
    } catch (err) {
      setEmailNotice({ tone: "err", text: err instanceof Error ? err.message : "Could not change your email." });
    } finally {
      setEmailBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPw) {
      setPwNotice({ tone: "err", text: "Enter your current password." });
      return;
    }
    if (newPw.length < MIN_PASSWORD) {
      setPwNotice({ tone: "err", text: `Your new password needs at least ${MIN_PASSWORD} characters.` });
      return;
    }
    if (newPw !== confirmPw) {
      setPwNotice({ tone: "err", text: "The new passwords do not match." });
      return;
    }
    if (!userEmail) {
      setPwNotice({ tone: "err", text: "Your email could not be read, so the password was not changed." });
      return;
    }
    setPwBusy(true);
    setPwNotice(null);
    try {
      const supabase = getSupabaseBrowser();
      // Prove it is you: the current password must be right before a new one is set.
      const check = await supabase.auth.signInWithPassword({ email: userEmail, password: currentPw });
      if (check.error) {
        setPwNotice({ tone: "err", text: "Your current password is not right." });
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: newPw });
      if (error) throw error;
      setPwNotice({ tone: "ok", text: "Password updated." });
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (err) {
      setPwNotice({ tone: "err", text: err instanceof Error ? err.message : "Could not change your password." });
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <div className="rd">
      <div className="rd-ttl">
        <div>
          <h1>My profile</h1>
          <p>Your sign-in details for ClerAEO.</p>
        </div>
      </div>

      <section className="rd-s" aria-labelledby="pfl-details">
        <div className="rd-cd pfl-card">
          <h2 id="pfl-details">Your details</h2>
          <dl className="pfl-dl">
            <dt>Brand</dt>
            <dd>{brandName || "No brand yet"}</dd>
            <dt>Plan</dt>
            <dd>{planLabel}</dd>
          </dl>
        </div>
      </section>

      <section className="rd-s" aria-labelledby="pfl-email">
        <form className="rd-cd pfl-card" onSubmit={changeEmail} noValidate>
          <h2 id="pfl-email">Change email</h2>
          <p className="pfl-hint">
            We send a confirmation link to the new address. Your sign-in changes only after you click it.
          </p>
          <label className="pfl-row">
            <span>New email</span>
            <input
              className="pfl-in"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={newEmail}
              onChange={(e) => {
                setNewEmail(e.target.value);
                setEmailNotice(null);
              }}
            />
          </label>
          {emailNotice ? <p className={`pfl-notice is-${emailNotice.tone}`} role="status">{emailNotice.text}</p> : null}
          <button type="submit" className="pfl-btn" disabled={emailBusy}>
            {emailBusy ? "Sending" : "Send confirmation link"}
          </button>
        </form>
      </section>

      <section className="rd-s" aria-labelledby="pfl-pw">
        <form className="rd-cd pfl-card" onSubmit={changePassword} noValidate>
          <h2 id="pfl-pw">Change password</h2>
          <p className="pfl-hint">Enter your current password, then choose a new one.</p>
          <label className="pfl-row">
            <span>Current password</span>
            <input
              className="pfl-in"
              type="password"
              autoComplete="current-password"
              value={currentPw}
              onChange={(e) => {
                setCurrentPw(e.target.value);
                setPwNotice(null);
              }}
            />
          </label>
          <label className="pfl-row">
            <span>New password</span>
            <input
              className="pfl-in"
              type="password"
              autoComplete="new-password"
              placeholder={`At least ${MIN_PASSWORD} characters`}
              value={newPw}
              onChange={(e) => {
                setNewPw(e.target.value);
                setPwNotice(null);
              }}
            />
          </label>
          <label className="pfl-row">
            <span>Confirm new password</span>
            <input
              className="pfl-in"
              type="password"
              autoComplete="new-password"
              value={confirmPw}
              onChange={(e) => {
                setConfirmPw(e.target.value);
                setPwNotice(null);
              }}
            />
          </label>
          {pwNotice ? <p className={`pfl-notice is-${pwNotice.tone}`} role="status">{pwNotice.text}</p> : null}
          <button type="submit" className="pfl-btn" disabled={pwBusy}>
            {pwBusy ? "Updating" : "Update password"}
          </button>
        </form>
      </section>

      <section className="rd-s" aria-labelledby="pfl-del">
        <div className="rd-cd pfl-card">
          <h2 id="pfl-del" className="pfl-danger">Delete account</h2>
          <p className="pfl-hint">
            Deleting your account is immediate and cannot be undone. It is not switched on yet, because what happens
            to your brands and scan history still has to be decided.
          </p>
          <button type="button" className="pfl-btn is-quiet" disabled>
            Delete my account
          </button>
        </div>
      </section>
    </div>
  );
}

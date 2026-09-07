"use client";

import { apiFetch } from "@/lib/auth-client";
import { useCallback, useEffect, useState } from "react";

/* Brand, the facts every scan, audit and brief is built on. Verdict first:
   what is still missing and what it costs. Aliases are load-bearing (a missing
   alias = an uncounted mention), so they live here, not frozen at onboarding. */

const FIELDS: { key: string; label: string; hint: string }[] = [
  { key: "brandVoice", label: "Brand voice", hint: "e.g. warm, expert, no-nonsense" },
  { key: "targetAudience", label: "Target audience", hint: "who you sell to" },
  { key: "products", label: "Products / services", hint: "what you offer" },
  { key: "differentiators", label: "Key differentiators", hint: "why you, not them" },
  { key: "writingStyle", label: "Writing style", hint: "how briefs should read" },
  { key: "thingsToAvoid", label: "Things to avoid", hint: "words, claims, tones to skip" },
  { key: "ctaStyle", label: "CTA style", hint: "how you ask readers to act" },
  { key: "additionalNotes", label: "Additional notes", hint: "anything else" },
];

interface Profile {
  brandName: string;
  websiteUrl: string;
  primaryIndustry: string;
  description: string;
  brandAliases: string[];
  domainVariations: string[];
  domainVerified: boolean;
  /** v3 collection settings; absent on a server without the v3 migration. */
  market?: string;
  markets?: string[];
  language?: string;
  collectorOptOut?: boolean;
  collectionSettingsAvailable?: boolean;
}

/* Common markets, uppercase ISO 3166-1 alpha-2. The select is deliberately
   short; a workspace outside this list picks the closest and tells us. */
const MARKET_OPTIONS: { code: string; label: string }[] = [
  { code: "IN", label: "India (IN)" },
  { code: "US", label: "United States (US)" },
  { code: "GB", label: "United Kingdom (GB)" },
  { code: "CA", label: "Canada (CA)" },
  { code: "AU", label: "Australia (AU)" },
  { code: "DE", label: "Germany (DE)" },
  { code: "FR", label: "France (FR)" },
  { code: "NL", label: "Netherlands (NL)" },
  { code: "SG", label: "Singapore (SG)" },
  { code: "AE", label: "United Arab Emirates (AE)" },
  { code: "JP", label: "Japan (JP)" },
  { code: "BR", label: "Brazil (BR)" },
];

const COLLECTOR_PRIVACY_SENTENCE =
  "Your tracked prompts are sent to third-party collection vendors and AI providers to be answered, and those vendors may retain them. Opting out keeps prompts on official APIs only (ChatGPT, Gemini, Perplexity, Claude); Google AI Overviews, Google AI Mode and Copilot have no API and are then not collected at all, their tiles read missing with the reason.";

interface Verification {
  websiteUrl: string;
  domain: string;
  token: string;
  verified: boolean;
  verifiedAt: string | null;
  method: string | null;
  dnsRecord: string;
  metaTag: string;
}

function ChipList({
  items,
  onRemove,
  emptyLabel,
  disabled,
}: {
  items: string[];
  onRemove: (value: string) => void;
  emptyLabel: string;
  disabled: boolean;
}) {
  if (items.length === 0) {
    return <p className="dash-page-sub">{emptyLabel}</p>;
  }
  return (
    <div className="br-chips">
      {items.map((item) => (
        <span key={item} className="br-chip">
          {item}
          <button
            type="button"
            aria-label={`Remove ${item}`}
            disabled={disabled}
            onClick={() => onRemove(item)}
          >
            ×
          </button>
        </span>
      ))}
    </div>
  );
}

interface BrandPanelProps {
  /** "standard" | "pro"; Standard tracks one market, Pro up to five. */
  plan?: string;
}

export function BrandPanel({ plan = "standard" }: BrandPanelProps) {
  const [kit, setKit] = useState<Record<string, string>>({});
  const [profile, setProfile] = useState<Profile | null>(null);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [completeness, setCompleteness] = useState<number | null>(null);
  const [aliasDraft, setAliasDraft] = useState("");
  const [variationDraft, setVariationDraft] = useState("");
  const [showKit, setShowKit] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    // Each source is independent: one failure must not blank the others, and
    // no verdict is shown for data we failed to fetch.
    const readJson = async (res: Response) => {
      try {
        return await res.json();
      } catch {
        return null;
      }
    };
    try {
      const [kitRes, profileRes, verifyRes] = await Promise.all([
        apiFetch("/api/workspace/brand-kit"),
        apiFetch("/api/workspace/brand-profile"),
        apiFetch("/api/workspace/domain-verification"),
      ]);
      const kitJson = await readJson(kitRes);
      if (kitRes.ok && kitJson) {
        setKit((kitJson.kit ?? {}) as Record<string, string>);
        setCompleteness(kitJson.validation?.completeness ?? null);
      } else {
        setCompleteness(null);
      }
      const profileJson = await readJson(profileRes);
      if (profileRes.ok && profileJson?.profile) {
        setProfile(profileJson.profile as Profile);
      } else {
        setProfile(null);
        setLoadError(
          profileJson?.error ??
            "Couldn't load your brand profile. Refresh to try again."
        );
      }
      const verifyJson = await readJson(verifyRes);
      setVerification(verifyRes.ok && verifyJson ? (verifyJson as Verification) : null);
    } catch {
      setProfile(null);
      setVerification(null);
      setLoadError("Couldn't reach the server. Refresh to try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveKit() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiFetch("/api/workspace/brand-kit", {
        method: "PUT",
        body: JSON.stringify({ kit }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not save");
      setCompleteness(json.validation?.completeness ?? null);
      setMsg("Saved");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function saveProfile(patch: Partial<Profile>) {
    if (savingProfile) return; // one write at a time, concurrent PATCHes drop entries
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const res = await apiFetch("/api/workspace/brand-profile", {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not save");

      // Re-read the stored truth (the server dedupes and caps lists) but merge
      // ONLY the fields this patch touched, a chip save must not overwrite
      // identity fields the user is still typing.
      const fresh = await apiFetch("/api/workspace/brand-profile");
      const freshJson = await fresh.json().catch(() => null);
      const stored = fresh.ok ? (freshJson?.profile as Profile | undefined) : undefined;
      if (stored) {
        setProfile((prev) => {
          if (!prev) return stored;
          const merged = { ...prev, domainVerified: stored.domainVerified };
          for (const key of Object.keys(patch) as (keyof Profile)[]) {
            (merged[key] as Profile[keyof Profile]) = stored[key];
          }
          return merged;
        });
      }

      if (json.domainReset) {
        setProfileMsg("Saved, the website changed, so domain verification was reset");
        // Verification instructions belong to the new domain now.
        const verifyRes = await apiFetch("/api/workspace/domain-verification");
        const verifyJson = await verifyRes.json().catch(() => null);
        setVerification(verifyRes.ok && verifyJson ? (verifyJson as Verification) : null);
      } else {
        const listPatched =
          patch.brandAliases !== undefined || patch.domainVariations !== undefined;
        const dropped =
          listPatched &&
          stored &&
          ((patch.brandAliases?.length ?? 0) > stored.brandAliases.length ||
            (patch.domainVariations?.length ?? 0) > stored.domainVariations.length);
        setProfileMsg(
          dropped ? "Already on the list (or the limit was reached)" : "Saved"
        );
      }
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSavingProfile(false);
    }
  }

  async function verifyDomain() {
    setVerifying(true);
    setVerifyMsg(null);
    try {
      const res = await apiFetch("/api/workspace/domain-verification", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.verified) {
        throw new Error(
          json.error ??
            "Could not find the record yet, DNS changes can take a few minutes"
        );
      }
      setVerifyMsg("Verified, site audits are unlocked");
      await load();
    } catch (err) {
      setVerifyMsg(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setVerifying(false);
    }
  }

  const aliases = profile?.brandAliases ?? [];
  const variations = profile?.domainVariations ?? [];
  const verified = verification?.verified ?? profile?.domainVerified ?? false;

  // Verdict: count only what the founder can act on right now, and only when
  // the underlying data actually loaded, never score a failed fetch.
  const gaps: string[] = [];
  if (!verified) gaps.push("verify your domain to unlock site audits");
  if (aliases.length === 0)
    gaps.push("add the other names AI might call you, so mentions aren't missed");
  if (completeness === null || completeness < 70)
    gaps.push("fill more of the Brand Kit so briefs sound like you");
  const verdictReady = !loading && profile !== null;

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Brand</h1>
        <p className="dash-page-sub">
          Everything ClerAEO knows about you, scans, audits and briefs are all
          built on these facts.
        </p>
      </header>

      {loadError ? <p className="dash-prompts-error">{loadError}</p> : null}

      {verdictReady ? (
        <div className="cb-verdict">
          <div className="cb-verdict-main">
            <span
              className="cb-verdict-rank"
              style={{ color: gaps.length === 0 ? "var(--pos)" : "var(--warn)" }}
            >
              {3 - gaps.length}
              <span className="br-verdict-denom">/3</span>
            </span>
            <span className="cb-verdict-copy">
              {gaps.length === 0
                ? "Your brand profile is complete, scans, audits and briefs all have what they need."
                : `Your brand profile is ${3 - gaps.length} of 3 ready, ${gaps.join(" · ")}.`}
            </span>
          </div>
          {verified ? (
            <span className="cb-verdict-clear">
              <i className="ti ti-shield-check" aria-hidden="true" />
              Domain verified
            </span>
          ) : (
            <span className="src-verdict-note">
              <i className="ti ti-alert-triangle" aria-hidden="true" />
              Domain not verified
            </span>
          )}
        </div>
      ) : null}

      {loading ? <p className="dash-page-sub">Loading…</p> : null}

      {!loading && profile ? (
        <>
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Identity</div>
                <div className="dash-card-sub">
                  Used as the brand name in every scan and as the site we audit
                </div>
              </div>
            </div>
            <div className="br-grid">
              <label className="dash-brand-field">
                <span className="dash-brand-label">Brand name</span>
                <input
                  className="dash-opp-search"
                  value={profile.brandName}
                  onChange={(e) =>
                    setProfile({ ...profile, brandName: e.target.value })
                  }
                />
              </label>
              <label className="dash-brand-field">
                <span className="dash-brand-label">Website</span>
                <input
                  className="dash-opp-search"
                  value={profile.websiteUrl}
                  onChange={(e) =>
                    setProfile({ ...profile, websiteUrl: e.target.value })
                  }
                />
              </label>
              <label className="dash-brand-field">
                <span className="dash-brand-label">Industry</span>
                <input
                  className="dash-opp-search"
                  value={profile.primaryIndustry}
                  onChange={(e) =>
                    setProfile({ ...profile, primaryIndustry: e.target.value })
                  }
                />
              </label>
              <label className="dash-brand-field br-span">
                <span className="dash-brand-label">What you do</span>
                <textarea
                  className="dash-task-notes-input"
                  rows={2}
                  value={profile.description}
                  onChange={(e) =>
                    setProfile({ ...profile, description: e.target.value })
                  }
                />
              </label>
            </div>
            <p className="dash-trend-note">
              Changing the website resets domain verification, ownership is
              proven per domain.
            </p>
            <div className="dash-task-actions">
              <button
                type="button"
                className="dash-btn dash-btn-primary"
                disabled={savingProfile}
                onClick={() =>
                  void saveProfile({
                    brandName: profile.brandName,
                    websiteUrl: profile.websiteUrl,
                    primaryIndustry: profile.primaryIndustry,
                    description: profile.description,
                  })
                }
              >
                {savingProfile ? "Saving…" : "Save identity"}
              </button>
              {profileMsg ? (
                <span className="dash-cand-quota" role="status">{profileMsg}</span>
              ) : null}
            </div>
          </div>

          <CollectionCard
            profile={profile}
            plan={plan}
            saving={savingProfile}
            message={profileMsg}
            onSave={(patch) => void saveProfile(patch)}
          />

          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">
                  Also known as ({aliases.length})
                </div>
                <div className="dash-card-sub">
                  Every other name AI might use for you. A missing alias means a
                  real mention goes uncounted and your score reads low.
                </div>
              </div>
            </div>
            <ChipList
              items={aliases}
              onRemove={(value) =>
                void saveProfile({
                  brandAliases: aliases.filter((a) => a !== value),
                })
              }
              emptyLabel="No aliases yet, add any shortened, spaced or legal-entity version of your name."
              disabled={savingProfile}
            />
            <div className="dash-task-actions">
              <input
                className="dash-opp-search"
                placeholder='e.g. "Be Minimalist"'
                value={aliasDraft}
                onChange={(e) => setAliasDraft(e.target.value)}
                aria-label="New alias"
                disabled={savingProfile}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && aliasDraft.trim() && !savingProfile) {
                    e.preventDefault();
                    void saveProfile({
                      brandAliases: [...aliases, aliasDraft.trim()],
                    });
                    setAliasDraft("");
                  }
                }}
              />
              <button
                type="button"
                className="dash-btn"
                disabled={savingProfile || !aliasDraft.trim()}
                onClick={() => {
                  void saveProfile({
                    brandAliases: [...aliases, aliasDraft.trim()],
                  });
                  setAliasDraft("");
                }}
              >
                Add alias
              </button>
            </div>

            <div className="br-divider" />

            <div className="dash-card-title">
              Other domains ({variations.length})
            </div>
            <div className="dash-card-sub">
              Old or regional domains that still point at you, citations to
              these count as yours.
            </div>
            <ChipList
              items={variations}
              onRemove={(value) =>
                void saveProfile({
                  domainVariations: variations.filter((d) => d !== value),
                })
              }
              emptyLabel="No other domains recorded."
              disabled={savingProfile}
            />
            <div className="dash-task-actions">
              <input
                className="dash-opp-search"
                placeholder="e.g. minimalist.in"
                value={variationDraft}
                onChange={(e) => setVariationDraft(e.target.value)}
                aria-label="New domain"
                disabled={savingProfile}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && variationDraft.trim() && !savingProfile) {
                    e.preventDefault();
                    void saveProfile({
                      domainVariations: [...variations, variationDraft.trim()],
                    });
                    setVariationDraft("");
                  }
                }}
              />
              <button
                type="button"
                className="dash-btn"
                disabled={savingProfile || !variationDraft.trim()}
                onClick={() => {
                  void saveProfile({
                    domainVariations: [...variations, variationDraft.trim()],
                  });
                  setVariationDraft("");
                }}
              >
                Add domain
              </button>
            </div>
          </div>

          {verification ? (
            <div className="dash-card">
              <div className="dash-card-header has-action">
                <div>
                  <div className="dash-card-title">Domain ownership</div>
                  <div className="dash-card-sub">
                    {verified
                      ? `Verified${verification.verifiedAt ? ` on ${new Date(verification.verifiedAt).toLocaleDateString()}` : ""}${verification.method ? ` by ${verification.method === "dns_txt" ? "DNS record" : "meta tag"}` : ""}, site audits are unlocked.`
                      : "We only fetch a site whose owner proved it's theirs. Add either record below, then press Verify."}
                  </div>
                </div>
                {!verified ? (
                  <button
                    type="button"
                    className="dash-btn dash-btn-primary"
                    disabled={verifying}
                    onClick={() => void verifyDomain()}
                  >
                    {verifying ? "Checking…" : "Verify domain"}
                  </button>
                ) : null}
              </div>
              {!verified ? (
                <>
                  <div className="br-record">
                    <span className="br-record-label">
                      Option 1 · DNS TXT record on {verification.domain || "your domain"}
                    </span>
                    <code>{verification.dnsRecord}</code>
                  </div>
                  <div className="br-record">
                    <span className="br-record-label">
                      Option 2 · meta tag in your homepage &lt;head&gt;
                    </span>
                    <code>{verification.metaTag}</code>
                  </div>
                  {verifyMsg ? (
                    <p className="dash-trend-note" role="status">{verifyMsg}</p>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}

          <div className="dash-card">
            <div className="dash-card-header has-action">
              <div>
                <div className="dash-card-title">
                  Brand Kit
                  {completeness !== null ? (
                    <span className="br-kit-pct">{Math.round(completeness)}% complete</span>
                  ) : null}
                </div>
                <div className="dash-card-sub">
                  Teaches ClerAEO to write briefs in your voice, the fuller it
                  is, the less editing you do
                </div>
              </div>
              <button
                type="button"
                className="sh-rule-toggle"
                aria-expanded={showKit}
                onClick={() => setShowKit((v) => !v)}
              >
                {showKit ? "− Show less" : "+ Edit all 8 fields"}
              </button>
            </div>
            {showKit ? (
              <>
                <div className="dash-brand-grid">
                  {FIELDS.map((f) => (
                    <label key={f.key} className="dash-brand-field">
                      <span className="dash-brand-label">{f.label}</span>
                      <textarea
                        className="dash-task-notes-input"
                        rows={2}
                        placeholder={f.hint}
                        value={kit[f.key] ?? ""}
                        onChange={(e) =>
                          setKit((k) => ({ ...k, [f.key]: e.target.value }))
                        }
                      />
                    </label>
                  ))}
                </div>
                <div className="dash-task-actions">
                  <button
                    type="button"
                    className="dash-btn dash-btn-primary"
                    disabled={saving}
                    onClick={saveKit}
                  >
                    {saving ? "Saving…" : "Save Brand Kit"}
                  </button>
                  {msg ? <span className="dash-cand-quota" role="status">{msg}</span> : null}
                </div>
              </>
            ) : (
              <div className="br-kit-summary">
                {FIELDS.map((f) => (
                  <span
                    key={f.key}
                    className={`br-kit-pill${kit[f.key]?.trim() ? " is-filled" : ""}`}
                    title={kit[f.key]?.trim() ? kit[f.key] : "Not filled yet"}
                  >
                    {kit[f.key]?.trim() ? "✓" : "○"} {f.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

/* Collection settings: which market the answers are located in, the language,
   and whether the browser collector may be used. Saved through the same
   brand-profile PATCH as everything else on this page. */
function CollectionCard({
  profile,
  plan,
  saving,
  message,
  onSave,
}: {
  profile: Profile;
  plan: string;
  saving: boolean;
  message: string | null;
  onSave: (patch: Partial<Profile>) => void;
}) {
  const available = profile.collectionSettingsAvailable !== false;
  const isPro = plan === "pro";
  const markets = profile.markets && profile.markets.length > 0 ? profile.markets : [profile.market ?? "US"];
  const primary = markets[0];
  const collectorOn = !(profile.collectorOptOut ?? false);
  const [draftMarket, setDraftMarket] = useState("");
  const optionsFor = (current: string) =>
    MARKET_OPTIONS.some((o) => o.code === current)
      ? MARKET_OPTIONS
      : [{ code: current, label: current }, ...MARKET_OPTIONS];

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <div className="dash-card-title">Collection</div>
          <div className="dash-card-sub">
            Where answers are located, which language is asked, and which collection paths may be used.
          </div>
        </div>
      </div>
      {!available ? (
        <p className="dash-trend-note">
          Collection settings are not available on this server yet. Answers use the defaults: market US, English.
        </p>
      ) : null}
      <div className="br-grid">
        <label className="dash-brand-field">
          <span className="dash-brand-label">{isPro ? "Primary market" : "Market"}</span>
          <select
            className="dash-opp-search"
            value={primary}
            disabled={saving || !available}
            onChange={(e) => onSave({ markets: [e.target.value.toUpperCase(), ...markets.slice(1)] })}
          >
            {optionsFor(primary).map((o) => (
              <option key={o.code} value={o.code}>
                {o.label}
              </option>
            ))}
          </select>
          <span className="dash-trend-note">
            {isPro
              ? "Pro tracks up to 5 markets; each is collected as its own series."
              : "Standard tracks one market. Upgrade to Pro to track more than one."}
          </span>
        </label>
        <label className="dash-brand-field">
          <span className="dash-brand-label">Language</span>
          <input className="dash-opp-search" value="English only at launch" readOnly aria-readonly="true" />
          <span className="dash-trend-note">Prompts are asked in English (en) in every market for now.</span>
        </label>
      </div>
      {isPro ? (
        <>
          <div className="dash-card-sub" style={{ marginTop: 12 }}>
            Additional markets ({Math.max(0, markets.length - 1)} of 4)
          </div>
          <ChipList
            items={markets.slice(1)}
            onRemove={(code) => onSave({ markets: markets.filter((m) => m !== code) })}
            emptyLabel="No additional markets."
            disabled={saving || !available}
          />
          <div className="dash-task-actions">
            <select
              className="dash-opp-search"
              value={draftMarket}
              aria-label="Add a market"
              disabled={saving || !available || markets.length >= 5}
              onChange={(e) => setDraftMarket(e.target.value)}
            >
              <option value="">Add a market…</option>
              {MARKET_OPTIONS.filter((o) => !markets.includes(o.code)).map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="dash-btn"
              disabled={saving || !available || !draftMarket || markets.length >= 5}
              onClick={() => {
                onSave({ markets: [...markets, draftMarket] });
                setDraftMarket("");
              }}
            >
              Add market
            </button>
          </div>
        </>
      ) : null}

      <div className="br-divider" />

      <label className="br-toggle">
        <input
          type="checkbox"
          checked={collectorOn}
          disabled={saving || !available}
          onChange={(e) => onSave({ collectorOptOut: !e.target.checked })}
        />
        <span>
          <b>Use browser collector</b>
          <span className="dash-trend-note" style={{ display: "block" }}>
            Collects answers from the consumer interfaces (ChatGPT, Gemini, Google AI Overviews, AI Mode, Copilot) the
            way a person in your market would see them. {COLLECTOR_PRIVACY_SENTENCE}
          </span>
        </span>
      </label>
      {message ? (
        <p className="dash-trend-note" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}

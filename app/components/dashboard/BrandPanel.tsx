"use client";

import { apiFetch } from "@/lib/auth-client";
import type { SalesChannel } from "@/lib/sales-channels";
import { RETAILERS } from "@/lib/source-types";
import { useCallback, useEffect, useMemo, useState } from "react";

/* Brand, the facts every scan, audit and brief is built on. Redesigned per
   docs/Dashboard Redesign/CHANGES.md, Section — Settings, S.3 Brand.
   One card holds identity + aliases + domains behind one Save footer (the
   old page had three separate save contexts with no unsaved-state signal).
   Domain ownership and Brand Kit are their own cards so one failed fetch
   never blanks the other two. Market/Language and the browser-collector
   switch are dropped from Settings for now (S.5.2, S.5.3), no replacement
   location proposed yet. */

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
  salesChannels: SalesChannel[];
  salesChannelsAvailable: boolean;
}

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

// Client-side mirror of the server check (S.5.4): catches a bare ".in"
// before it round-trips, the server remains the authority on save.
const DOMAIN_SHAPE_RE = /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/i;

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function shortDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function methodLabel(method: string | null): string {
  return method === "dns_txt" ? "DNS record" : method === "meta_tag" ? "meta tag" : "verification";
}

export function BrandPanel() {
  const [loading, setLoading] = useState(true);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState(false);

  const [verification, setVerification] = useState<Verification | null>(null);
  const [verificationError, setVerificationError] = useState(false);

  const [kit, setKit] = useState<Record<string, string>>({});
  const [kitError, setKitError] = useState(false);

  // Draft state for the Brand card: edits live here until Save commits them
  // together, so the card carries one dirty flag instead of three contexts.
  const [brandName, setBrandName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [primaryIndustry, setPrimaryIndustry] = useState("");
  const [description, setDescription] = useState("");
  const [aliases, setAliases] = useState<string[]>([]);
  const [domains, setDomains] = useState<string[]>([]);
  const [aliasInput, setAliasInput] = useState("");
  const [domainInput, setDomainInput] = useState("");
  const [domainInputErr, setDomainInputErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const [salesChannels, setSalesChannels] = useState<SalesChannel[]>([]);
  const [salesSaving, setSalesSaving] = useState(false);
  const [salesMsg, setSalesMsg] = useState<string | null>(null);

  const [verifying, setVerifying] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [method, setMethod] = useState<"dns" | "meta">("dns");

  const [showKit, setShowKit] = useState(false);
  const [kitDraft, setKitDraft] = useState<Record<string, string>>({});
  const [kitSaving, setKitSaving] = useState(false);
  const [kitMsg, setKitMsg] = useState<string | null>(null);

  function syncDraftFrom(p: Profile) {
    setBrandName(p.brandName);
    setWebsiteUrl(p.websiteUrl);
    setPrimaryIndustry(p.primaryIndustry);
    setDescription(p.description);
    setAliases(p.brandAliases);
    setDomains(p.domainVariations);
    setSalesChannels(p.salesChannels ?? []);
  }

  const loadBrand = useCallback(async () => {
    setProfileError(false);
    try {
      const res = await apiFetch("/api/workspace/brand-profile");
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.profile) {
        setProfile(null);
        setProfileError(true);
        return;
      }
      setProfile(json.profile as Profile);
      syncDraftFrom(json.profile as Profile);
    } catch {
      setProfile(null);
      setProfileError(true);
    }
  }, []);

  const loadVerification = useCallback(async () => {
    setVerificationError(false);
    try {
      const res = await apiFetch("/api/workspace/domain-verification");
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) {
        setVerification(null);
        setVerificationError(true);
        return;
      }
      setVerification(json as Verification);
    } catch {
      setVerification(null);
      setVerificationError(true);
    }
  }, []);

  const loadKit = useCallback(async () => {
    setKitError(false);
    try {
      const res = await apiFetch("/api/workspace/brand-kit");
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) {
        setKitError(true);
        return;
      }
      const loaded = (json.kit ?? {}) as Record<string, string>;
      setKit(loaded);
      setKitDraft(loaded);
    } catch {
      setKitError(true);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await Promise.all([loadBrand(), loadVerification(), loadKit()]);
      setLoading(false);
    })();
  }, [loadBrand, loadVerification, loadKit]);

  const dirty = useMemo(() => {
    if (!profile) return false;
    return (
      brandName !== profile.brandName ||
      websiteUrl !== profile.websiteUrl ||
      primaryIndustry !== profile.primaryIndustry ||
      description !== profile.description ||
      !sameList(aliases, profile.brandAliases) ||
      !sameList(domains, profile.domainVariations)
    );
  }, [profile, brandName, websiteUrl, primaryIndustry, description, aliases, domains]);

  const salesDirty = useMemo(
    () => Boolean(profile) && JSON.stringify(salesChannels) !== JSON.stringify(profile?.salesChannels ?? []),
    [profile, salesChannels]
  );

  const salesValid = salesChannels.every(
    (channel) => channel.retailer !== "other" || Boolean(channel.url?.trim())
  );

  async function saveBrand() {
    if (!profile || saving || !dirty) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      const res = await apiFetch("/api/workspace/brand-profile", {
        method: "PATCH",
        body: JSON.stringify({
          brandName,
          websiteUrl,
          primaryIndustry,
          description,
          brandAliases: aliases,
          domainVariations: domains,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not save");

      const fresh = await apiFetch("/api/workspace/brand-profile");
      const freshJson = await fresh.json().catch(() => null);
      if (fresh.ok && freshJson?.profile) {
        setProfile(freshJson.profile as Profile);
        syncDraftFrom(freshJson.profile as Profile);
      }

      if (json.domainReset) {
        setSaveMsg("Saved, the website changed, so domain verification was reset");
        await loadVerification();
      } else {
        setSaveMsg("Saved");
      }
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  function addAlias() {
    const value = aliasInput.trim();
    if (!value || aliases.some((a) => a.toLowerCase() === value.toLowerCase())) return;
    setAliases((prev) => [...prev, value]);
    setAliasInput("");
  }

  function addDomain() {
    const value = domainInput.trim();
    if (!value) return;
    if (!DOMAIN_SHAPE_RE.test(value)) {
      setDomainInputErr(`"${value}" doesn't look like a domain (e.g. minimalist.in)`);
      return;
    }
    if (domains.some((d) => d.toLowerCase() === value.toLowerCase())) {
      setDomainInputErr(null);
      setDomainInput("");
      return;
    }
    setDomains((prev) => [...prev, value]);
    setDomainInput("");
    setDomainInputErr(null);
  }

  function retailerLabel(retailer: string): string {
    if (retailer === "own_site") return "Our own website";
    if (retailer === "other") return "Other";
    return RETAILERS.find((entry) => entry.domain === retailer)?.name ?? retailer;
  }

  function selectSalesChannels(selected: string[]) {
    setSalesMsg(null);
    const current = new Map(salesChannels.map((channel) => [channel.retailer, channel]));
    setSalesChannels(
      selected.slice(0, 20).map((retailer) => current.get(retailer) ?? { retailer, url: null })
    );
  }

  function updateSalesUrl(retailer: string, url: string) {
    setSalesMsg(null);
    setSalesChannels((current) =>
      current.map((channel) =>
        channel.retailer === retailer ? { ...channel, url: url.trim() ? url : null } : channel
      )
    );
  }

  async function saveSalesChannels() {
    if (!profile || salesSaving || !salesDirty || !salesValid) return;
    setSalesSaving(true);
    setSalesMsg(null);
    try {
      const res = await apiFetch("/api/workspace/brand-profile", {
        method: "PATCH",
        body: JSON.stringify({ salesChannels }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Could not save sales channels");
      setProfile((current) => current ? { ...current, salesChannels } : current);
      setSalesMsg("Saved");
    } catch (err) {
      setSalesMsg(err instanceof Error ? err.message : "Could not save sales channels");
    } finally {
      setSalesSaving(false);
    }
  }

  async function verifyDomain() {
    setVerifying(true);
    setVerifyMsg(null);
    try {
      const res = await apiFetch("/api/workspace/domain-verification", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.verified) {
        throw new Error(json.error ?? "Could not find the record yet, DNS changes can take a few minutes");
      }
      setVerifyMsg("Verified");
      await loadVerification();
    } catch (err) {
      setVerifyMsg(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setVerifying(false);
    }
  }

  async function saveKit() {
    setKitSaving(true);
    setKitMsg(null);
    try {
      const res = await apiFetch("/api/workspace/brand-kit", {
        method: "PUT",
        body: JSON.stringify({ kit: kitDraft }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not save");
      setKit(kitDraft);
      setKitMsg("Saved");
    } catch (err) {
      setKitMsg(err instanceof Error ? err.message : "Could not save");
    } finally {
      setKitSaving(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setVerifyMsg("Copied");
      window.setTimeout(() => setVerifyMsg((m) => (m === "Copied" ? null : m)), 2000);
    } catch {
      // Clipboard permission denied: the code block is still selectable by hand.
    }
  }

  const filledCount = FIELDS.filter((f) => kit[f.key]?.trim()).length;
  const verified = verification?.verified ?? false;

  if (loading) {
    return (
      <>
        {[0, 1, 2].map((i) => (
          <div key={i} className="rd-s">
            <div className="rd-cd" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }} aria-busy="true">
              <span className="rd-sk" style={{ width: "30%" }} />
              <span className="rd-sk" style={{ width: "70%" }} />
              <span className="rd-sk" style={{ width: "50%" }} />
            </div>
          </div>
        ))}
      </>
    );
  }

  return (
    <>
      <section className="rd-s" aria-label="Brand">
        <div className="rd-sh"><div><h2>Brand</h2></div></div>
        {profileError || !profile ? (
          <div className="rd-cd rd-err">
            <span>Brand couldn&apos;t load.</span>
            <button type="button" className="rd-btn" onClick={() => void loadBrand()}>Try again</button>
          </div>
        ) : (
          <div className="rd-cd">
            <div className="st-grid">
              <label className="st-field">
                <span>Brand name</span>
                <input className="st-in" value={brandName} onChange={(e) => setBrandName(e.target.value)} />
              </label>
              <label className="st-field">
                <span>Industry</span>
                <input className="st-in" value={primaryIndustry} onChange={(e) => setPrimaryIndustry(e.target.value)} />
              </label>
              <label className="st-field st-span">
                <span>Website</span>
                <input className="st-in" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} />
              </label>
              <label className="st-field st-span">
                <span>What you do</span>
                <textarea className="st-in" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
              </label>
            </div>
            <p className="st-note">Changing the website resets domain verification, ownership is proven per domain.</p>

            <div className="st-taghead">Also known as ({aliases.length})</div>
            <div className="st-tags">
              {aliases.length === 0 ? (
                <p className="rd-note" style={{ margin: 0 }}>No aliases yet, add any shortened, spaced or legal-entity version of your name.</p>
              ) : (
                <div className="st-chips">
                  {aliases.map((a) => (
                    <span key={a} className="st-chip">
                      {a}
                      <button type="button" aria-label={`Remove ${a}`} onClick={() => setAliases((prev) => prev.filter((v) => v !== a))}>×</button>
                    </span>
                  ))}
                </div>
              )}
              <div className="st-addrow">
                <input
                  className="st-in"
                  placeholder='e.g. "Be Minimalist"'
                  aria-label="New alias"
                  value={aliasInput}
                  onChange={(e) => setAliasInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addAlias();
                    }
                  }}
                />
                <button type="button" className="st-btn" disabled={!aliasInput.trim()} onClick={addAlias}>Add alias</button>
              </div>
            </div>

            <div className="st-divider" />

            <div className="st-taghead">Other domains ({domains.length})</div>
            <div className="st-tags">
              {domains.length === 0 ? (
                <p className="rd-note" style={{ margin: 0 }}>No other domains recorded.</p>
              ) : (
                <div className="st-chips">
                  {domains.map((d) => (
                    <span key={d} className="st-chip">
                      {d}
                      <button type="button" aria-label={`Remove ${d}`} onClick={() => setDomains((prev) => prev.filter((v) => v !== d))}>×</button>
                    </span>
                  ))}
                </div>
              )}
              <div className="st-addrow">
                <input
                  className="st-in"
                  placeholder="e.g. minimalist.in"
                  aria-label="New domain"
                  value={domainInput}
                  onChange={(e) => {
                    setDomainInput(e.target.value);
                    setDomainInputErr(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addDomain();
                    }
                  }}
                />
                <button type="button" className="st-btn" disabled={!domainInput.trim()} onClick={addDomain}>Add domain</button>
              </div>
              {domainInputErr ? <p className="st-msg is-err" role="alert">{domainInputErr}</p> : null}
            </div>

            <div className="st-foot">
              <button type="button" className="st-btn-p" disabled={saving || !dirty} onClick={() => void saveBrand()}>
                {saving ? "Saving…" : "Save"}
              </button>
              {saveMsg ? <span className="st-msg" role="status">{saveMsg}</span> : null}
            </div>
          </div>
        )}
      </section>

      <section className="rd-s" aria-label="Where do you sell?">
        <div className="rd-sh"><div><h2>Where do you sell?</h2><p>Used only to suggest listings on channels you actually use</p></div></div>
        {profileError || !profile ? (
          <div className="rd-cd rd-err">Brand sales channels couldn&apos;t load.</div>
        ) : !profile.salesChannelsAvailable ? (
          <div className="rd-cd rd-err">Sales channels are not available on this server yet.</div>
        ) : (
          <div className="rd-cd">
            {salesChannels.length === 0 ? (
              <p className="st-note" style={{ paddingTop: 16 }}>
                Not set. Recommendations will not suggest marketplace listings until you add where you sell.
              </p>
            ) : null}
            <div className="st-grid">
              <label className="st-field st-span">
                <span>Retailers and marketplaces, select up to 20</span>
                <select
                  className="st-in"
                  multiple
                  size={9}
                  style={{ height: "auto", minHeight: 180, padding: 8 }}
                  value={salesChannels.map((channel) => channel.retailer)}
                  onChange={(event) =>
                    selectSalesChannels(Array.from(event.currentTarget.selectedOptions, (option) => option.value))
                  }
                >
                  <optgroup label="Your store">
                    <option value="own_site">Our own website</option>
                    <option value="other">Other</option>
                  </optgroup>
                  <optgroup label="India">
                    {RETAILERS.filter((retailer) => retailer.region === "IN").map((retailer) => (
                      <option key={retailer.domain} value={retailer.domain}>{retailer.name} ({retailer.domain})</option>
                    ))}
                  </optgroup>
                  <optgroup label="Global">
                    {RETAILERS.filter((retailer) => retailer.region === "GLOBAL").map((retailer) => (
                      <option key={retailer.domain} value={retailer.domain}>{retailer.name} ({retailer.domain})</option>
                    ))}
                  </optgroup>
                </select>
                <span className="rd-note">Hold Command or Ctrl to select more than one.</span>
              </label>
            </div>

            {salesChannels.length > 0 ? <div className="st-divider" /> : null}
            {salesChannels.map((channel) => (
              <div className="st-grid" key={channel.retailer}>
                <label className="st-field st-span">
                  <span>{retailerLabel(channel.retailer)} {channel.retailer === "other" ? "URL" : "brand page URL, optional"}</span>
                  <div className="st-addrow" style={{ marginTop: 0 }}>
                    <input
                      className="st-in"
                      type="url"
                      inputMode="url"
                      placeholder={channel.retailer === "own_site" ? websiteUrl : "https://..."}
                      value={channel.url ?? ""}
                      required={channel.retailer === "other"}
                      onChange={(event) => updateSalesUrl(channel.retailer, event.target.value)}
                    />
                    <button
                      type="button"
                      className="st-btn"
                      onClick={() => selectSalesChannels(salesChannels.filter((item) => item.retailer !== channel.retailer).map((item) => item.retailer))}
                      aria-label={`Remove ${retailerLabel(channel.retailer)}`}
                    >
                      Remove
                    </button>
                  </div>
                </label>
              </div>
            ))}

            <div className="st-foot">
              <button
                type="button"
                className="st-btn-p"
                disabled={salesSaving || !salesDirty || !salesValid}
                onClick={() => void saveSalesChannels()}
              >
                {salesSaving ? "Saving..." : "Save"}
              </button>
              {!salesValid ? <span className="st-msg is-err" role="alert">Other needs an https URL.</span> : null}
              {salesMsg ? <span className="st-msg" role="status">{salesMsg}</span> : null}
            </div>
          </div>
        )}
      </section>

      <section className="rd-s" aria-label="Domain ownership">
        <div className="rd-sh"><div><h2>Domain ownership</h2></div></div>
        <p className="st-note">Optional. ClerAEO reads your public pages without it; verification is kept for future features that use private data.</p>
        {verificationError || !verification ? (
          <div className="rd-cd rd-err">
            <span>Domain ownership couldn&apos;t load.</span>
            <button type="button" className="rd-btn" onClick={() => void loadVerification()}>Try again</button>
          </div>
        ) : verified ? (
          <div className="rd-cd">
            <div className="st-drow">
              <span className="st-dstatus">
                <i className="rd-dot g" aria-hidden="true" />
                Verified by {methodLabel(verification.method)}
                {verification.verifiedAt ? ` · ${shortDate(verification.verifiedAt)}` : ""}
              </span>
              <button type="button" className="st-btn" disabled={verifying} onClick={() => void verifyDomain()}>
                {verifying ? "Checking…" : "Check again"}
              </button>
            </div>
            {verifyMsg ? <p className="st-msg" style={{ margin: "0 20px 16px" }} role="status">{verifyMsg}</p> : null}
          </div>
        ) : (
          <div className="rd-cd">
            <div className="st-drow">
              <span className="st-dstatus">
                <i className="rd-dot w" aria-hidden="true" />
                Not verified
              </span>
            </div>
            <div className="st-expand">
              <div className="st-seg" role="group" aria-label="Verification method">
                <button type="button" aria-pressed={method === "dns"} onClick={() => setMethod("dns")}>DNS TXT record</button>
                <button type="button" aria-pressed={method === "meta"} onClick={() => setMethod("meta")}>Meta tag</button>
              </div>
              {method === "dns" ? (
                <div className="st-copyrow">
                  <code className="st-code">{verification.dnsRecord}</code>
                  <button type="button" className="st-btn" onClick={() => void copy(verification.dnsRecord)}>Copy</button>
                </div>
              ) : (
                <div className="st-copyrow">
                  <code className="st-code">{verification.metaTag}</code>
                  <button type="button" className="st-btn" onClick={() => void copy(verification.metaTag)}>Copy</button>
                </div>
              )}
              <p className="rd-note" style={{ margin: 0 }}>
                {method === "dns"
                  ? `Add this as a TXT record on ${verification.domain || "your domain"}, then press Verify. DNS changes can take a few minutes.`
                  : "Add this tag inside your homepage <head>, then press Verify."}
              </p>
              <div className="st-foot" style={{ padding: 0, border: 0, marginTop: 0 }}>
                <button type="button" className="st-btn-p" disabled={verifying} onClick={() => void verifyDomain()}>
                  {verifying ? "Checking…" : "Verify domain"}
                </button>
                {verifyMsg ? <span className="st-msg" role="status">{verifyMsg}</span> : null}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="rd-s" aria-label="Brand Kit">
        <div className="rd-sh"><div><h2>Brand Kit</h2><p>Teaches ClerAEO to write briefs in your voice</p></div></div>
        {kitError ? (
          <div className="rd-cd rd-err">
            <span>Brand Kit couldn&apos;t load.</span>
            <button type="button" className="rd-btn" onClick={() => void loadKit()}>Try again</button>
          </div>
        ) : (
          <div className="rd-cd">
            <div className="st-drow st-kithead">
              <span>{filledCount} of {FIELDS.length} fields filled</span>
              <button type="button" className="st-btn" onClick={() => setShowKit((v) => !v)}>
                {showKit ? "Show less" : "Edit all 8 fields"}
              </button>
            </div>
            {showKit ? (
              <>
                <div className="st-grid">
                  {FIELDS.map((f) => (
                    <label key={f.key} className="st-field st-span">
                      <span>{f.label}</span>
                      <textarea
                        className="st-in"
                        rows={2}
                        placeholder={f.hint}
                        value={kitDraft[f.key] ?? ""}
                        onChange={(e) => setKitDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                      />
                    </label>
                  ))}
                </div>
                <div className="st-foot">
                  <button type="button" className="st-btn-p" disabled={kitSaving} onClick={() => void saveKit()}>
                    {kitSaving ? "Saving…" : "Save Brand Kit"}
                  </button>
                  {kitMsg ? <span className="st-msg" role="status">{kitMsg}</span> : null}
                </div>
              </>
            ) : (
              <div className="st-list">
                {FIELDS.map((f) => {
                  const set = Boolean(kit[f.key]?.trim());
                  return (
                    <button key={f.key} type="button" className="st-lrow" onClick={() => setShowKit(true)}>
                      <span>{f.label}</span>
                      <span className={`st-lstatus${set ? " is-set" : ""}`}>{set ? "Added · Edit" : "Not set · Add"}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}

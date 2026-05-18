"use client";

import { PromptAccordion } from "@/app/components/PromptAccordion";
import { inferBrandFromInput } from "@/lib/brand";
import type { ScanResult } from "@/lib/types";
import { FormEvent, useEffect, useState } from "react";

const EXAMPLES = [
  { brand: "nike.com", category: "running shoes" },
  { brand: "Notion", category: "productivity software" },
  { brand: "HubSpot", category: "CRM software" },
];

export default function Home() {
  const [brandInput, setBrandInput] = useState("");
  const [brandName, setBrandName] = useState("");
  const [brandNameTouched, setBrandNameTouched] = useState(false);
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);

  useEffect(() => {
    if (!brandNameTouched && brandInput.trim()) {
      setBrandName(inferBrandFromInput(brandInput));
    }
  }, [brandInput, brandNameTouched]);

  function applyExample(ex: (typeof EXAMPLES)[0]) {
    setBrandInput(ex.brand);
    setCategory(ex.category);
    setBrandNameTouched(false);
    setBrandName(inferBrandFromInput(ex.brand));
    setError(null);
    setResult(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandInput: brandInput.trim(),
          brandName: brandName.trim() || undefined,
          category: category.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Scan failed");
      }
      setResult(data as ScanResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <div className="hero">
        <h1 className="logo">
          the<span>AEO</span>
        </h1>
        <p className="tagline">
          Check your LLM visibility. See how often your brand appears when
          people ask AI discovery questions in your category.
        </p>

        <form className="form" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Brand name or website"
            value={brandInput}
            onChange={(e) => setBrandInput(e.target.value)}
            disabled={loading}
            required
          />
          {brandInput.trim() ? (
            <BrandNameEdit
              brandName={brandName}
              loading={loading}
              onChange={(value) => {
                setBrandNameTouched(true);
                setBrandName(value);
              }}
            />
          ) : null}
          <input
            type="text"
            placeholder="Category or market (e.g. running shoes, CRM software)"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            disabled={loading}
            required
          />
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? "Scanning..." : "Check Visibility"}
          </button>
          <p className="note">
            Each scan runs about 10 discovery-style prompts and may take 30–60
            seconds.
          </p>
        </form>

        <p className="examples">
          Try:{" "}
          {EXAMPLES.map((ex, i) => (
            <span key={ex.brand}>
              {i > 0 && ", "}
              <button type="button" onClick={() => applyExample(ex)}>
                {ex.brand}
              </button>
            </span>
          ))}
        </p>

        {error && <div className="error">{error}</div>}
        {loading && (
          <p className="loading">
            Running discovery-style prompts. This may take 30–60 seconds.
          </p>
        )}
      </div>

      {result && <ResultsView result={result} />}
    </main>
  );
}

function BrandNameEdit({
  brandName,
  loading,
  onChange,
}: {
  brandName: string;
  loading: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="brand-edit">
      <label htmlFor="brandName">Detected brand name (edit if needed)</label>
      <input
        id="brandName"
        type="text"
        value={brandName}
        onChange={(e) => onChange(e.target.value)}
        disabled={loading}
        required
      />
    </div>
  );
}

function ResultsView({ result }: { result: ScanResult }) {
  const mentionPct = Math.round(result.mentionRate * 100);
  const mentionedCount = result.promptResults.filter((r) => r.mentioned).length;

  return (
    <section className="results" aria-live="polite">
      <div className="score-hero">
        <div className="score-value">{result.score}</div>
        <p className="score-label">
          LLM Visibility Score for {result.brandName} in {result.category}
        </p>
        <p className="disclaimer">{result.disclaimer}</p>
      </div>

      <div className="cards">
        <div className="card">
          <h3>Mention Rate</h3>
          <div className="value">{mentionPct}%</div>
          <p className="sub">
            Your brand appeared in {mentionedCount} of {result.promptCount} AI
            answers
          </p>
        </div>
        <div className="card">
          <h3>Average Position</h3>
          <div className="value">
            {result.avgPosition !== null
              ? `#${result.avgPosition.toFixed(1)}`
              : "—"}
          </div>
          <p className="sub">
            {result.avgPosition !== null
              ? "When mentioned in ranked lists"
              : "Not ranked in discovery answers"}
          </p>
        </div>
        <div className="card">
          <h3>Sentiment</h3>
          <div className="value capitalize">{result.sentiment}</div>
          <p className="sub">When your brand was mentioned</p>
        </div>
        <div className="card">
          <h3>Model</h3>
          <div className="value model-value">{result.model}</div>
          <p className="sub">OpenAI scan (ChatGPT-style)</p>
        </div>
      </div>

      <div className="section">
        <h2>Top Competitors</h2>
        {result.topCompetitors.length === 0 ? (
          <p className="empty">No competitors extracted from this scan.</p>
        ) : (
          <ul className="competitor-list">
            {result.topCompetitors.map((c) => (
              <li key={c.name}>
                <span>{c.name}</span>
                <span>{c.count} mentions</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="section">
        <h2>Missing Topics</h2>
        {result.missingTopics.length === 0 ? (
          <p className="empty">
            Your brand appeared across all scanned discovery topics.
          </p>
        ) : (
          <ul>
            {result.missingTopics.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="section">
        <h2>Why This Score</h2>
        <ul>
          {result.whyThisScore.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      <PromptAccordion results={result.promptResults} />

      <div className="cta">
        <h2>Want to improve your AEO score?</h2>
        <p>
          We found {result.missingTopics.length} topic
          {result.missingTopics.length === 1 ? "" : "s"} where competitors may
          appear more often. A deeper audit can map content gaps and
          recommendations.
        </p>
        <button type="button" onClick={() => window.scrollTo({ top: 0 })}>
          Run another scan
        </button>
      </div>
    </section>
  );
}

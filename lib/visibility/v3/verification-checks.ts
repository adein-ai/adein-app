// The five checks a large headline movement must pass before it is published.
//
// Rule 5 names them: sample composition, completion, collection methods, detection and the raw
// answers. They exist to catch a movement caused by our own collection changing, not by the
// brand's visibility changing. A movement that passes them is published in full.
//
// Every check is computed from stored rows. None of them is a statistical test, and none of them
// can cap or damp a figure: each returns pass or fail, and a fail explains what was found.
import { ANALYSIS_VERSION, feedsPublishedHeadline } from "./constants";
import { analysisIndeterminate, isObservedRow, type V3ReadRow } from "./read-model";
import type { VerificationCheck, VerificationOutcome } from "./publication";

export interface CheckInput {
  /** Rows in the candidate's reporting window. */
  rows: V3ReadRow[];
  /** Runs in the batch that triggered the candidate. */
  batchRunsTotal: number;
  batchRunsCompleted: number;
  /** Answers behind the retained headline, for a composition comparison. */
  previousAnalysedAnswers: number | null;
  candidateAnalysedAnswers: number;
}

/**
 * How far the candidate period's answer count may sit from the retained period's before the
 * sample is treated as a different sample rather than the same one measured again. A composition
 * rule about what was asked, not a claim about the difference between two numbers.
 */
export const SAMPLE_COMPOSITION_TOLERANCE = 0.25;

export function runVerificationChecks(input: CheckInput): VerificationOutcome {
  const passed: VerificationCheck[] = [];
  const failed: VerificationOutcome["failed"] = [];
  const scheduled = input.rows.filter((row) => feedsPublishedHeadline(row.run.kind)).filter(isObservedRow);

  // 1. Sample composition: did we measure the same thing, or a different thing?
  const previous = input.previousAnalysedAnswers;
  if (previous === null || previous === 0) {
    passed.push("sample_composition");
  } else {
    const larger = Math.max(previous, input.candidateAnalysedAnswers);
    const smaller = Math.min(previous, input.candidateAnalysedAnswers);
    const drift = larger > 0 ? (larger - smaller) / larger : 0;
    if (drift <= SAMPLE_COMPOSITION_TOLERANCE) passed.push("sample_composition");
    else
      failed.push({
        check: "sample_composition",
        detail: `This period analysed ${input.candidateAnalysedAnswers} answers against ${previous} last period, a ${(drift * 100).toFixed(2)}% change in sample size.`,
      });
  }

  // 2. Completion: did the batch that triggered this actually deliver?
  if (input.batchRunsTotal === 0) {
    failed.push({ check: "batch_completion", detail: "The triggering batch recorded no runs." });
  } else if (input.batchRunsCompleted === input.batchRunsTotal) {
    passed.push("batch_completion");
  } else {
    failed.push({
      check: "batch_completion",
      detail: `${input.batchRunsCompleted} of ${input.batchRunsTotal} runs in the batch delivered everything they were asked for.`,
    });
  }

  // 3. Collection method: did the instrument change mid-window? A brand can look like it moved
  // simply because an engine switched from the collector to the API.
  const methodsByEngine = new Map<string, Set<string>>();
  for (const row of scheduled) {
    const set = methodsByEngine.get(row.raw.engine) ?? new Set<string>();
    set.add(row.raw.collection_method);
    methodsByEngine.set(row.raw.engine, set);
  }
  const mixed = [...methodsByEngine.entries()].filter(([, methods]) => methods.size > 1);
  if (mixed.length === 0) passed.push("collection_method");
  else
    failed.push({
      check: "collection_method",
      detail: `Collection changed inside the window for ${mixed.map(([engine, m]) => `${engine} (${[...m].join(", ")})`).join("; ")}.`,
    });

  // 4. Detection: is every answer scored by the current rules, with evidence behind each mention?
  const analysed = scheduled.filter((row) => row.raw.status !== "no_surface" && row.analysis !== null);
  const staleVersion = analysed.filter((row) => row.analysis?.analysis_version !== ANALYSIS_VERSION).length;
  const mentionsWithoutEvidence = analysed.filter(
    (row) => row.analysis?.brand_mentioned && (row.analysis.mention_spans ?? []).every((span) => !span.evidence)
  ).length;
  if (staleVersion === 0 && mentionsWithoutEvidence === 0) passed.push("detection");
  else
    failed.push({
      check: "detection",
      detail: [
        staleVersion > 0 ? `${staleVersion} answers were scored under an older detection version.` : "",
        mentionsWithoutEvidence > 0 ? `${mentionsWithoutEvidence} mentions carry no evidence.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    });

  // 5. Raw answers: can the movement be read back to stored text?
  const mentioned = analysed.filter((row) => row.analysis?.brand_mentioned);
  const usable = scheduled.filter((row) => !analysisIndeterminate(row.analysis));
  if (usable.length === 0) {
    failed.push({ check: "raw_answers", detail: "No usable answers were stored for this period." });
  } else if (mentioned.length === 0 || mentioned.some((row) => typeof row.raw.answer_text === "string")) {
    // At least one mention can be read back, or there are no mentions to read back.
    passed.push("raw_answers");
  } else {
    failed.push({
      check: "raw_answers",
      detail: "None of this period's mentions could be read back to a stored answer.",
    });
  }

  return { passed, failed };
}

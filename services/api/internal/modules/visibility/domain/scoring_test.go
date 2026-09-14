package visibility

import (
	"testing"
	"time"
)

func TestVisibilityScoreIsMentionRateOnly(t *testing.T) {
	// Position and coverage must not move the number (formula change 2026-09-14).
	got := ComputeVisibilityScore(Components{MentionRate: 40, PositionQuality: 100, LLMCoverage: 100})
	if got != 40 {
		t.Fatalf("expected 40, got %v", got)
	}
	if got := ComputeVisibilityScore(Components{MentionRate: 100.0 / 6}); got != 16.67 {
		t.Fatalf("expected 16.67, got %v", got)
	}
	if ComputePromptScore(true, nil) != 100 || ComputePromptScore(false, nil) != 0 {
		t.Fatal("per-answer score must be 100 when mentioned and 0 when not")
	}
}

func TestFormatDeltaDisplay(t *testing.T) {
	flat := FormatDeltaDisplay(2.4)
	if flat.Label != "flat" || flat.Value != nil {
		t.Fatalf("expected flat delta, got %+v", flat)
	}

	up := FormatDeltaDisplay(6.2)
	if up.Label != "up" || up.Value == nil || *up.Value != 6.2 {
		t.Fatalf("expected up delta 6.2, got %+v", up)
	}
}

func TestAggregateByPlatformAllowsSliceScore(t *testing.T) {
	now := time.Now().UTC().Format(time.RFC3339)
	samples := []SampleInput{
		{Platform: "chatgpt", Topic: "A", Prompt: "p1", BrandMentioned: true, SampledAt: now},
		{Platform: "chatgpt", Topic: "B", Prompt: "p2", BrandMentioned: true, SampledAt: now},
		{Platform: "chatgpt", Topic: "C", Prompt: "p3", BrandMentioned: false, SampledAt: now},
	}
	result := AggregateByPlatform(samples, "chatgpt", sliceAggregateOptions(7, ScoreVersion, []string{"chatgpt", "claude"}))
	if result.Score == nil {
		t.Fatal("expected platform slice score on first scan")
	}
	if *result.Score <= 0 {
		t.Fatalf("expected positive platform score, got %v", *result.Score)
	}
}

func TestAggregateVisibilityLowConfidence(t *testing.T) {
	result := AggregateVisibility(nil, AggregateOptions{ScoreVersion: ScoreVersion})
	if result.Score != nil {
		t.Fatalf("expected nil score for low confidence, got %v", *result.Score)
	}
	if result.Confidence != ConfidenceLow {
		t.Fatalf("expected low confidence, got %s", result.Confidence)
	}
}

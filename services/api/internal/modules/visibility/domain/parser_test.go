package visibility

import "testing"

func TestRankByOrderOfMention(t *testing.T) {
	text := "Nike leads the market for performance runners. Acme is a solid second choice with durable cushioning. Adidas remains a popular third option."
	parsed := ParseBrandMention(
		text,
		[]string{"Acme"},
		nil,
		true,
		nil,
		[]string{"Nike", "Adidas"},
	)
	if !parsed.Mentioned {
		t.Fatal("expected brand mentioned")
	}
	if parsed.Position == nil || *parsed.Position != 2 {
		t.Fatalf("expected position 2, got %#v", parsed.Position)
	}
}

func TestIsCompetitorColdStart(t *testing.T) {
	samples := []SampleInput{
		{
			Platform:        "chatgpt",
			SampledAt:       "2026-07-08T10:00:00Z",
			Indeterminate:   false,
			CompetitorNames: []string{"Nike"},
		},
		{
			Platform:        "chatgpt",
			SampledAt:       "2026-07-09T10:00:00Z",
			Indeterminate:   false,
			CompetitorNames: []string{"Nike"},
		},
	}
	if !IsCompetitorColdStart(samples, "Nike") {
		t.Fatal("expected cold start with only 2 days of competitor data")
	}
	samples = append(samples, SampleInput{
		Platform:        "chatgpt",
		SampledAt:       "2026-07-10T10:00:00Z",
		Indeterminate:   false,
		CompetitorNames: []string{"Nike"},
	})
	if IsCompetitorColdStart(samples, "Nike") {
		t.Fatal("expected cold start to end after 3 days")
	}
}

func TestNormalizeWindowDays(t *testing.T) {
	if NormalizeWindowDays(30) != 30 {
		t.Fatal("expected 30")
	}
	if NormalizeWindowDays(12) != 7 {
		t.Fatal("expected default 7")
	}
}

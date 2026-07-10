package llm

import (
	"strings"
	"time"

	"github.com/theaeo/api/internal/modules/visibility/domain"
)

type PersistableSample struct {
	Platform        string
	Topic           string
	Prompt          string
	BrandMentioned  bool
	Position        *float64
	Indeterminate   bool
	CitedURLs       []string
	CompetitorNames []string
}

func PromptResultsToPersistSamples(results []PromptResult, platform, sampledAt string) []PersistableSample {
	out := make([]PersistableSample, 0, len(results))
	for _, result := range results {
		responseText := strings.TrimSpace(result.AnswerSummary + " " + result.Evidence)
		indeterminate := len(responseText) < visibility.IndeterminateMinLength
		out = append(out, PersistableSample{
			Platform:        platform,
			Topic:           result.Topic,
			Prompt:          result.Prompt,
			BrandMentioned:    result.Mentioned && !indeterminate,
			Position:        result.Position,
			Indeterminate:   indeterminate,
			CitedURLs:       result.CitedURLs,
			CompetitorNames: result.Competitors,
		})
	}
	return out
}

func SamplesForScanPersist(results []PlatformScanResult, workspaceID, sampleDate, sampleSlot string) []PersistableSample {
	now := time.Now().UTC().Format(time.RFC3339)
	out := make([]PersistableSample, 0)
	for _, row := range results {
		for _, sample := range PromptResultsToPersistSamples(row.PromptResults, row.Platform, now) {
			out = append(out, sample)
		}
	}
	_ = workspaceID
	_ = sampleDate
	_ = sampleSlot
	return out
}

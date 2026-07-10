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

func PromptResultsToPersistSamples(results []PromptResult, platform, brandName, sampledAt string) []PersistableSample {
	out := make([]PersistableSample, 0, len(results))
	aliases := visibility.BuildAliasList(brandName, nil)
	for _, result := range results {
		out = append(out, promptResultToPersistSample(result, platform, aliases, sampledAt))
	}
	return out
}

func promptResultToPersistSample(result PromptResult, platform string, aliases []string, sampledAt string) PersistableSample {
	responseText := strings.TrimSpace(result.AnswerSummary + " " + result.Evidence)
	parsed := visibility.ParseBrandMention(
		responseText,
		aliases,
		result.CitedURLs,
		result.Mentioned,
		result.Position,
		result.Competitors,
	)
	return PersistableSample{
		Platform:        platform,
		Topic:           result.Topic,
		Prompt:          result.Prompt,
		BrandMentioned:  parsed.Mentioned && !parsed.Indeterminate,
		Position:        parsed.Position,
		Indeterminate:   parsed.Indeterminate,
		CitedURLs:       result.CitedURLs,
		CompetitorNames: result.Competitors,
	}
}

func SamplesForScanPersist(results []PlatformScanResult, brandName, workspaceID, sampleDate, sampleSlot string) []PersistableSample {
	now := time.Now().UTC().Format(time.RFC3339)
	out := make([]PersistableSample, 0)
	for _, row := range results {
		for _, sample := range PromptResultsToPersistSamples(row.PromptResults, row.Platform, brandName, now) {
			out = append(out, sample)
		}
	}
	_ = workspaceID
	_ = sampleDate
	_ = sampleSlot
	return out
}

func promptResultsToSamples(results []PromptResult, platform, brandName, sampledAt string) []visibility.SampleInput {
	aliases := visibility.BuildAliasList(brandName, nil)
	out := make([]visibility.SampleInput, 0, len(results))
	for _, result := range results {
		sample := promptResultToPersistSample(result, platform, aliases, sampledAt)
		out = append(out, visibility.SampleInput{
			Platform:        platform,
			Topic:           result.Topic,
			Prompt:          result.Prompt,
			BrandMentioned:  sample.BrandMentioned,
			Position:        sample.Position,
			Indeterminate:   sample.Indeterminate,
			SampledAt:       sampledAt,
			CitedURLs:       sample.CitedURLs,
			CompetitorNames: sample.CompetitorNames,
		})
	}
	return out
}

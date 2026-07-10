package llm

import (
	"strconv"
	"strings"
	"time"

	"github.com/theaeo/api/internal/modules/visibility/domain"
)

func ComputeScoreFromPromptResults(results []PromptResult, platform, scoreVersion string) ScoreBreakdown {
	samples := promptResultsToSamples(results, platform, time.Now().UTC().Format(time.RFC3339))
	aggregate := visibility.AggregateVisibility(samples, visibility.AggregateOptions{
		WindowDays:   7,
		ScoreVersion: scoreVersion,
	})

	mentioned := make([]PromptResult, 0)
	for _, row := range results {
		if row.Mentioned {
			mentioned = append(mentioned, row)
		}
	}
	var avgPosition *float64
	if len(mentioned) > 0 {
		total := 0.0
		count := 0
		for _, row := range mentioned {
			if row.Position != nil {
				total += *row.Position
				count++
			}
		}
		if count > 0 {
			avg := total / float64(count)
			avgPosition = &avg
		}
	}

	score := 0.0
	if aggregate.Score != nil {
		score = *aggregate.Score
	}

	return ScoreBreakdown{
		MentionRate:     aggregate.Components.MentionRate / 100,
		MentionPoints:   int(aggregate.Components.MentionRate*0.5 + 0.5),
		AvgPosition:     avgPosition,
		PositionPoints:  int(aggregate.Components.PositionQuality*0.3 + 0.5),
		PositionQuality: aggregate.Components.PositionQuality,
		SentimentLabel:  dominantSentiment(results),
		SentimentPoints: 0,
		CoveragePoints:  int(aggregate.Components.LLMCoverage*0.2 + 0.5),
		LLMCoverage:     aggregate.Components.LLMCoverage,
		TotalScore:      score,
		ScoreVersion:    scoreVersion,
	}
}

func ComputeScoreAcrossPlatforms(platformResults []PlatformScanResult, scoreVersion string) ScoreBreakdown {
	sampledAt := time.Now().UTC().Format(time.RFC3339)
	samples := make([]visibility.SampleInput, 0)
	for _, row := range platformResults {
		samples = append(samples, promptResultsToSamples(row.PromptResults, row.Platform, sampledAt)...)
	}
	aggregate := visibility.AggregateVisibility(samples, visibility.AggregateOptions{
		WindowDays:   7,
		ScoreVersion: scoreVersion,
	})

	flat := flattenPromptResults(platformResults)
	mentioned := make([]PromptResult, 0)
	for _, row := range flat {
		if row.Mentioned {
			mentioned = append(mentioned, row)
		}
	}
	var avgPosition *float64
	if len(mentioned) > 0 {
		total := 0.0
		count := 0
		for _, row := range mentioned {
			if row.Position != nil {
				total += *row.Position
				count++
			}
		}
		if count > 0 {
			avg := total / float64(count)
			avgPosition = &avg
		}
	}

	score := 0.0
	if aggregate.Score != nil {
		score = *aggregate.Score
	}

	return ScoreBreakdown{
		MentionRate:     aggregate.Components.MentionRate / 100,
		MentionPoints:   int(aggregate.Components.MentionRate*0.5 + 0.5),
		AvgPosition:     avgPosition,
		PositionPoints:  int(aggregate.Components.PositionQuality*0.3 + 0.5),
		PositionQuality: aggregate.Components.PositionQuality,
		SentimentLabel:  dominantSentiment(flat),
		SentimentPoints: 0,
		CoveragePoints:  int(aggregate.Components.LLMCoverage*0.2 + 0.5),
		LLMCoverage:     aggregate.Components.LLMCoverage,
		TotalScore:      score,
		ScoreVersion:    scoreVersion,
	}
}

func promptResultsToSamples(results []PromptResult, platform, sampledAt string) []visibility.SampleInput {
	out := make([]visibility.SampleInput, 0, len(results))
	for _, result := range results {
		responseText := strings.TrimSpace(result.AnswerSummary + " " + result.Evidence)
		indeterminate := len(responseText) < visibility.IndeterminateMinLength
		out = append(out, visibility.SampleInput{
			Platform:        platform,
			Topic:           result.Topic,
			Prompt:          result.Prompt,
			BrandMentioned:  result.Mentioned && !indeterminate,
			Position:        result.Position,
			Indeterminate:   indeterminate,
			SampledAt:       sampledAt,
			CitedURLs:       result.CitedURLs,
			CompetitorNames: result.Competitors,
		})
	}
	return out
}

func dominantSentiment(results []PromptResult) string {
	counts := map[string]int{}
	for _, row := range results {
		if !row.Mentioned {
			continue
		}
		counts[row.Sentiment]++
	}
	best := "not mentioned"
	bestCount := 0
	for sentiment, count := range counts {
		if count > bestCount {
			best = sentiment
			bestCount = count
		}
	}
	return best
}

func AggregateCompetitors(results []PromptResult, brandName string) []CompetitorCount {
	brandLower := strings.ToLower(strings.TrimSpace(brandName))
	counts := map[string]int{}
	display := map[string]string{}
	for _, row := range results {
		for _, raw := range row.Competitors {
			name := visibility.NormalizeCompetitorName(raw)
			if name == "" || strings.ToLower(name) == brandLower {
				continue
			}
			key := strings.ToLower(name)
			counts[key]++
			if _, ok := display[key]; !ok {
				display[key] = name
			}
		}
	}
	out := make([]CompetitorCount, 0, len(counts))
	for key, count := range counts {
		out = append(out, CompetitorCount{Name: display[key], Count: count})
	}
	sortCompetitors(out)
	if len(out) > 5 {
		out = out[:5]
	}
	return out
}

func sortCompetitors(rows []CompetitorCount) {
	for i := 0; i < len(rows); i++ {
		for j := i + 1; j < len(rows); j++ {
			if rows[j].Count > rows[i].Count {
				rows[i], rows[j] = rows[j], rows[i]
			}
		}
	}
}

func BuildWhyThisScore(breakdown ScoreBreakdown) []string {
	mentionPct := int(breakdown.MentionRate*100 + 0.5)
	lines := []string{
		"Mention rate contributed " + strconv.Itoa(breakdown.MentionPoints) + "/50 points (" + strconv.Itoa(mentionPct) + "% of eligible responses mentioned your brand).",
	}
	if breakdown.AvgPosition != nil {
		lines = append(lines, "Position quality contributed "+strconv.Itoa(breakdown.PositionPoints)+"/30 points (harmonic mean, avg position #"+strconv.FormatFloat(*breakdown.AvgPosition, 'f', 1, 64)+").")
	} else {
		lines = append(lines, "Position quality contributed 0/30 points (brand was not ranked in lists).")
	}
	lines = append(lines, "LLM coverage contributed "+strconv.Itoa(breakdown.CoveragePoints)+"/20 points ("+strconv.Itoa(int(breakdown.LLMCoverage+0.5))+"% of tracked LLMs).")
	return lines
}

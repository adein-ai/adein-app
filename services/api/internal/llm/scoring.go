package llm

import (
	"strconv"
	"strings"
	"time"

	"github.com/theaeo/api/internal/modules/visibility/domain"
)

func ComputeScoreFromPromptResults(results []PromptResult, platform, brandName, scoreVersion string) ScoreBreakdown {
	samples := promptResultsToSamples(results, platform, brandName, time.Now().UTC().Format(time.RFC3339))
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

func ComputeScoreAcrossPlatforms(platformResults []PlatformScanResult, brandName, scoreVersion string) ScoreBreakdown {
	sampledAt := time.Now().UTC().Format(time.RFC3339)
	samples := make([]visibility.SampleInput, 0)
	for _, row := range platformResults {
		samples = append(samples, promptResultsToSamples(row.PromptResults, row.Platform, brandName, sampledAt)...)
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

// BuildWhyThisScore explains the visibility number, which is the mention rate alone. Position and
// engine coverage are reported beside it, not as points in it (composite removed 2026-09-14).
func BuildWhyThisScore(breakdown ScoreBreakdown) []string {
	lines := []string{
		"Visibility " + strconv.FormatFloat(breakdown.MentionRate*100, 'f', 2, 64) + "%: that share of analysed answers mentioned your brand.",
	}
	if breakdown.AvgPosition != nil {
		lines = append(lines, "Average position when mentioned: #"+strconv.FormatFloat(*breakdown.AvgPosition, 'f', 1, 64)+" (shown separately, not part of visibility).")
	} else {
		lines = append(lines, "Your brand was not ranked in any list (shown separately, not part of visibility).")
	}
	lines = append(lines, "Mentioned on "+strconv.Itoa(int(breakdown.LLMCoverage+0.5))+"% of tracked engines (shown separately, not part of visibility).")
	return lines
}

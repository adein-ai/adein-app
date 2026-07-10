package store

import (
	"context"
	"fmt"
	"time"

	"github.com/theaeo/api/internal/llm"
)

type PersistSampleRow struct {
	WorkspaceID     string
	PromptText      string
	Topic           string
	Platform        string
	SampleDate      string
	SampleSlot      string
	SampleIndex     int
	SampledAt       string
	BrandMentioned  bool
	Position        *float64
	Indeterminate   bool
	CitedURLs       []string
	CompetitorNames []string
	ScoreVersion    string
}

func (c *Client) PersistVisibilitySamples(ctx context.Context, rows []PersistSampleRow) (int, error) {
	if len(rows) == 0 {
		return 0, nil
	}
	payload := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		payload = append(payload, map[string]any{
			"workspace_id":     row.WorkspaceID,
			"prompt_text":      row.PromptText,
			"topic":            row.Topic,
			"platform":         row.Platform,
			"sample_date":      row.SampleDate,
			"sample_slot":      row.SampleSlot,
			"sample_index":     row.SampleIndex,
			"sampled_at":       row.SampledAt,
			"brand_mentioned":  row.BrandMentioned,
			"position":         row.Position,
			"indeterminate":    row.Indeterminate,
			"cited_urls":       row.CitedURLs,
			"competitor_names": row.CompetitorNames,
			"score_version":    row.ScoreVersion,
		})
	}
	var inserted []map[string]any
	if err := c.upsertRows(ctx, "visibility_samples", "workspace_id,prompt_text,platform,sample_date,sample_slot,sample_index", payload, &inserted); err != nil {
		return 0, err
	}
	return len(inserted), nil
}

func (c *Client) LogSampleFailure(ctx context.Context, input struct {
	WorkspaceID  string
	Platform     string
	PromptText   string
	SampleDate   string
	SampleSlot   string
	ErrorCode    string
	ErrorMessage string
}) error {
	message := input.ErrorMessage
	if len(message) > 500 {
		message = message[:500]
	}
	return c.insertRows(ctx, "visibility_sample_failures", map[string]any{
		"workspace_id":  input.WorkspaceID,
		"platform":      input.Platform,
		"prompt_text":   input.PromptText,
		"sample_date":   input.SampleDate,
		"sample_slot":   input.SampleSlot,
		"error_code":    input.ErrorCode,
		"error_message": message,
	}, nil)
}

func (c *Client) PersistScanResult(ctx context.Context, workspaceID, source string, result llm.ScanResult, scoreVersion string) (string, error) {
	now := time.Now().UTC().Format(time.RFC3339)
	var scanRows []struct {
		ID string `json:"id"`
	}
	if err := c.insertRows(ctx, "scans", map[string]any{
		"workspace_id":    workspaceID,
		"source":          source,
		"status":          "completed",
		"model":           result.Model,
		"brand_name":      result.BrandName,
		"category":        result.Category,
		"score":           result.Score,
		"mention_rate":    result.MentionRate,
		"avg_position":    result.AvgPosition,
		"sentiment":       result.Sentiment,
		"prompt_count":    result.PromptCount,
		"breakdown":       breakdownMap(result, scoreVersion),
		"top_competitors": competitorPayload(result.TopCompetitors),
		"missing_topics":  result.MissingTopics,
		"why_this_score":  result.WhyThisScore,
		"score_version":   scoreVersion,
		"started_at":      now,
		"completed_at":    now,
		"metadata":        map[string]any{},
	}, &scanRows); err != nil {
		return "", err
	}
	if len(scanRows) == 0 {
		return "", fmt.Errorf("failed to persist scan")
	}
	scanID := scanRows[0].ID

	promptRows := make([]map[string]any, 0)
	for _, platformResult := range result.PlatformResults {
		for _, item := range platformResult.PromptResults {
			promptRows = append(promptRows, map[string]any{
				"scan_id":        scanID,
				"workspace_id":   workspaceID,
				"platform":       platformResult.Platform,
				"prompt":         item.Prompt,
				"topic":          item.Topic,
				"mentioned":      item.Mentioned,
				"position":       item.Position,
				"sentiment":      item.Sentiment,
				"competitors":    item.Competitors,
				"answer_summary": item.AnswerSummary,
				"evidence":       item.Evidence,
			})
		}
	}
	if len(promptRows) > 0 {
		if err := c.insertRows(ctx, "scan_prompt_results", promptRows, nil); err != nil {
			return "", err
		}
	}

	platformScores := make([]map[string]any, 0, len(result.PlatformResults))
	for _, platformResult := range result.PlatformResults {
		platformScores = append(platformScores, map[string]any{
			"scan_id":          scanID,
			"workspace_id":     workspaceID,
			"platform":         platformResult.Platform,
			"visibility_score": platformResult.Score,
			"mention_rate":     platformResult.MentionRate,
			"avg_position":     platformResult.AvgPosition,
			"prompt_count":     platformResult.PromptCount,
		})
	}
	if len(platformScores) > 0 {
		if err := c.insertRows(ctx, "scan_platform_scores", platformScores, nil); err != nil {
			return "", err
		}
	}

	if err := c.upsertRows(ctx, "daily_visibility_snapshots", "workspace_id,snapshot_date,platform", []map[string]any{{
		"workspace_id":   workspaceID,
		"snapshot_date": now[:10],
		"platform":       "all",
		"score":          result.Score,
		"mention_rate":   result.MentionRate,
		"avg_position":   result.AvgPosition,
		"score_version":  scoreVersion,
	}}, nil); err != nil {
		return "", err
	}

	return scanID, nil
}

func breakdownMap(result llm.ScanResult, scoreVersion string) map[string]any {
	breakdown := llm.ComputeScoreAcrossPlatforms(result.PlatformResults, result.BrandName, scoreVersion)
	return map[string]any{
		"mentionRate":     breakdown.MentionRate,
		"mentionPoints":   breakdown.MentionPoints,
		"avgPosition":     breakdown.AvgPosition,
		"positionPoints":  breakdown.PositionPoints,
		"positionQuality": breakdown.PositionQuality,
		"sentimentLabel":  breakdown.SentimentLabel,
		"sentimentPoints": breakdown.SentimentPoints,
		"coveragePoints":  breakdown.CoveragePoints,
		"llmCoverage":     breakdown.LLMCoverage,
		"totalScore":      breakdown.TotalScore,
		"scoreVersion":    breakdown.ScoreVersion,
	}
}

func competitorPayload(items []llm.CompetitorCount) []map[string]any {
	out := make([]map[string]any, 0, len(items))
	for _, item := range items {
		out = append(out, map[string]any{"name": item.Name, "count": item.Count})
	}
	return out
}

func monthStartUTC() string {
	now := time.Now().UTC()
	start := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	return start.Format(time.RFC3339)
}

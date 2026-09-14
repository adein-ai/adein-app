package dashboard

import (
	"context"
	"errors"
	"math"
	"strings"

	"github.com/theaeo/api/internal/config"
	"github.com/theaeo/api/internal/modules/visibility/domain"
	"github.com/theaeo/api/internal/store"
)

var ErrNotFound = errors.New("dashboard not found")

type Service struct {
	store  *store.Client
	config config.Config
}

func NewService(storeClient *store.Client, cfg config.Config) *Service {
	return &Service{store: storeClient, config: cfg}
}

func (s *Service) LoadDashboard(ctx context.Context, workspaceSlug, userID string, windowDays int) (*visibility.DashboardPayload, error) {
	windowDays = visibility.NormalizeWindowDays(windowDays)
	slug := strings.ToLower(strings.TrimSpace(workspaceSlug))
	if slug == "" {
		return nil, ErrNotFound
	}

	workspace, err := s.store.GetWorkspaceBySlug(ctx, slug)
	if err != nil {
		return nil, err
	}
	if workspace == nil {
		return nil, ErrNotFound
	}

	member, err := s.store.IsWorkspaceMember(ctx, workspace.ID, userID)
	if err != nil {
		return nil, err
	}
	if !member {
		return nil, ErrNotFound
	}

	scoreVersion := visibility.ScoreVersion
	latestScan, err := s.store.GetLatestScan(ctx, workspace.ID, scoreVersion)
	if err != nil {
		return nil, err
	}
	if latestScan == nil {
		return nil, ErrNotFound
	}

	previousScans, err := s.store.GetPreviousScans(ctx, workspace.ID, scoreVersion, 2)
	if err != nil {
		return nil, err
	}
	snapshots, err := s.store.GetSnapshots(ctx, workspace.ID, scoreVersion, windowDays)
	if err != nil {
		return nil, err
	}
	promptRows, err := s.store.GetPromptResults(ctx, latestScan.ID)
	if err != nil {
		return nil, err
	}
	citations, err := s.store.GetCitations(ctx, latestScan.ID, 50)
	if err != nil {
		return nil, err
	}
	scanCount, err := s.store.CountCompletedScans(ctx, workspace.ID)
	if err != nil {
		return nil, err
	}

	previousPlatformScores := map[string]*float64{}
	if len(previousScans) > 1 {
		prevRows, err := s.store.GetPlatformScores(ctx, previousScans[1].ID)
		if err != nil {
			return nil, err
		}
		for _, row := range prevRows {
			// Stored visibility_score is the retired composite; the engine's number is its mention rate.
			if row.MentionRate != nil {
				value := ratePct(*row.MentionRate)
				previousPlatformScores[row.Platform] = &value
			}
		}
	}

	brandName := latestScan.BrandName
	if brandName == "" {
		brandName = "Brand"
	}

	activePlatformIDs := visibility.ActivePlatformIDs(s.config.OpenAIConfigured(), s.config.AnthropicConfigured())
	activePlatformLabels := visibility.ActivePlatformLabels(s.config.OpenAIConfigured(), s.config.AnthropicConfigured())

	sampleRows, err := s.store.LoadVisibilitySamples(ctx, workspace.ID, scoreVersion, windowDays)
	if err != nil {
		return nil, err
	}
	samples := toSampleInputs(sampleRows)

	headline := visibility.BuildVisibilityHeadline(samples, windowDays, scoreVersion)
	// Visibility is the mention rate. Stored scans.score is the retired composite on older rows, so
	// the fallback and the previous scan read the stored mention rate instead.
	score := 0.0
	if latestScan.MentionRate != nil {
		score = ratePct(*latestScan.MentionRate)
	}
	scoreDisplay := headline.Score
	if scoreDisplay != nil {
		score = *scoreDisplay
	}

	previousScore := score
	if len(previousScans) > 1 && previousScans[1].MentionRate != nil {
		previousScore = ratePct(*previousScans[1].MentionRate)
	}
	rawDelta := round1(score - previousScore)
	deltaDisplay := visibility.FormatDeltaDisplay(rawDelta)

	trend := buildTrend(snapshots, latestScan, score)
	competitors := toCompetitors(latestScan.Competitors)
	ranking := visibility.BuildRankingFromSamples(brandName, samples, competitors, windowDays, scoreVersion)
	topics := visibility.BuildTopicsFromSamples(samples, windowDays, scoreVersion)
	matrixBrands, matrixValues := visibility.BuildMatrixValues(brandName, samples, competitors, windowDays, scoreVersion, activePlatformIDs)
	platformScores := visibility.BuildPlatformScoresFromSamples(samples, previousPlatformScores, windowDays, scoreVersion, activePlatformIDs)

	promptDomainRows := toPromptResultRows(promptRows)
	aggregatePromptRows := visibility.PrimaryPlatformPromptRows(promptDomainRows)
	promptMentionCount := 0
	for _, row := range aggregatePromptRows {
		if row.Mentioned {
			promptMentionCount++
		}
	}

	radar := visibility.BuildCompetitorRadar(struct {
		BrandName          string
		Score              float64
		PromptMentionCount int
		AvgPosition        *float64
		TotalPrompts       int
		Competitors        []visibility.Competitor
		Breakdown          map[string]any
		PromptRows         []visibility.PromptResultRow
	}{
		BrandName:          brandName,
		Score:              score,
		PromptMentionCount: promptMentionCount,
		AvgPosition:        latestScan.AvgPosition,
		TotalPrompts:       len(promptRows),
		Competitors:        competitors,
		Breakdown:          latestScan.Breakdown,
		PromptRows:         aggregatePromptRows,
	})

	lastScanAt := latestScan.CompletedAt
	if lastScanAt == "" {
		lastScanAt = latestScan.CreatedAt
	}

	return &visibility.DashboardPayload{
		WorkspaceSlug: workspace.Slug,
		BrandName:     brandName,
		Score:         score,
		ScoreDisplay:  scoreDisplay,
		Confidence:    visibility.ConfidenceFromAggregate(headline),
		ScoreVersion:  headline.ScoreVersion,
		Delta:         rawDelta,
		DeltaDisplay:  deltaDisplay,
		Trend:         trend,
		MatrixReady:   visibility.IsMatrixReady(samples),
		Ranking:       ranking,
		Matrix: visibility.MatrixPayload{
			Platforms: activePlatformLabels,
			Brands:    matrixBrands,
			Values:    matrixValues,
		},
		Topics:          topics,
		Citations:       visibility.BuildCitations(toCitationRows(citations)),
		PromptAnalysis:  visibility.BuildPromptAnalysisRows(promptDomainRows),
		Radar:           radar,
		ActivePlatforms: activePlatformLabels,
		PlatformScores:  platformScores,
		LastScanAt:      &lastScanAt,
		ScanCount:       maxInt(scanCount, 1),
	}, nil
}

func toSampleInputs(rows []store.SampleRow) []visibility.SampleInput {
	out := make([]visibility.SampleInput, 0, len(rows))
	for _, row := range rows {
		out = append(out, visibility.SampleInput{
			Platform:        row.Platform,
			Topic:           row.Topic,
			Prompt:          row.Prompt,
			BrandMentioned:  row.BrandMentioned,
			Position:        row.Position,
			Indeterminate:   row.Indeterminate,
			SampledAt:       row.SampledAt,
			CitedURLs:       row.CitedURLs,
			CompetitorNames: row.CompetitorNames,
		})
	}
	return out
}

func toCompetitors(rows []store.Competitor) []visibility.Competitor {
	out := make([]visibility.Competitor, 0, len(rows))
	for _, row := range rows {
		out = append(out, visibility.Competitor{Name: row.Name, Count: row.Count})
	}
	return out
}

func toPromptResultRows(rows []store.PromptResultRow) []visibility.PromptResultRow {
	out := make([]visibility.PromptResultRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, visibility.PromptResultRow{
			ID:            row.ID,
			Platform:      row.Platform,
			Prompt:        row.Prompt,
			Topic:         row.Topic,
			Mentioned:     row.Mentioned,
			Position:      row.Position,
			Sentiment:     row.Sentiment,
			AnswerSummary: row.AnswerSummary,
			Evidence:      row.Evidence,
			Competitors:   row.Competitors,
		})
	}
	return out
}

func toCitationRows(rows []store.CitationDBRow) []visibility.CitationDBRow {
	out := make([]visibility.CitationDBRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, visibility.CitationDBRow{
			ID:            row.ID,
			Domain:        row.Domain,
			URLPath:       row.URLPath,
			Platform:      row.Platform,
			CitationCount: row.CitationCount,
			IsOwned:       row.IsOwned,
		})
	}
	return out
}

func buildTrend(snapshots []store.SnapshotRow, latestScan *store.ScanRow, score float64) []visibility.TrendPoint {
	// Plot the stored mention rate; rows without one are skipped rather than mixing in the retired
	// composite from snapshot.score.
	out := make([]visibility.TrendPoint, 0, len(snapshots))
	for _, item := range snapshots {
		if item.MentionRate == nil {
			continue
		}
		out = append(out, visibility.TrendPoint{
			Date:  item.SnapshotDate,
			Label: visibility.LabelDate(item.SnapshotDate),
			Score: ratePct(*item.MentionRate),
		})
	}
	if len(out) > 0 {
		return out
	}
	date := latestScan.CreatedAt
	return []visibility.TrendPoint{{
		Date:  date,
		Label: visibility.LabelDate(date),
		Score: score,
	}}
}

// ratePct turns a stored 0..1 mention rate into the 0..100 visibility scale, two decimals.
func ratePct(rate float64) float64 {
	return math.Round(rate*10000) / 100
}

func round1(v float64) float64 {
	return float64(int(v*10+0.5)) / 10
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

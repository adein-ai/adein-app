package workscan

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/theaeo/api/internal/config"
	"github.com/theaeo/api/internal/modules/visibility/dashboard"
	"github.com/theaeo/api/internal/llm"
	"github.com/theaeo/api/internal/store"
	"github.com/theaeo/api/internal/modules/visibility/domain"
)

var (
	ErrNotFound       = errors.New("workspace not found")
	ErrNoPrompts      = errors.New("no prompts configured for this workspace")
	ErrNoLLMPlatforms = errors.New("no LLM API keys are configured on the server")
)

type Service struct {
	store     *store.Client
	scanner   *llm.Scanner
	dashboard *dashboard.Service
	cfg       config.Config
}

func New(storeClient *store.Client, scanner *llm.Scanner, dashboardSvc *dashboard.Service, cfg config.Config) *Service {
	return &Service{
		store:     storeClient,
		scanner:   scanner,
		dashboard: dashboardSvc,
		cfg:       cfg,
	}
}

func (s *Service) RunNow(ctx context.Context, workspaceSlug, userID string) (*visibility.DashboardPayload, error) {
	contextData, err := s.store.GetWorkspaceScanContextBySlug(ctx, workspaceSlug, userID)
	if err != nil {
		return nil, err
	}
	if contextData == nil {
		return nil, ErrNotFound
	}
	if len(contextData.PromptTexts) == 0 {
		return nil, ErrNoPrompts
	}
	if len(s.scanner.EnabledPlatforms()) == 0 {
		return nil, ErrNoLLMPlatforms
	}

	scanResult, err := s.scanner.ExecuteWorkspaceScan(
		ctx,
		contextData.WebsiteURL,
		contextData.BrandName,
		contextData.Industry,
		contextData.PromptTexts,
	)
	if err != nil {
		return nil, err
	}

	if _, err := s.store.PersistScanResult(ctx, contextData.WorkspaceID, "run_now", scanResult, visibility.ScoreVersion); err != nil {
		return nil, fmt.Errorf("persist scan: %w", err)
	}

	now := time.Now().UTC()
	sampleDate := now.Format("2006-01-02")
	sampleSlot := "evening"
	if now.Hour() < 12 {
		sampleSlot = "morning"
	}
	sampledAt := now.Format(time.RFC3339)
	rows := make([]store.PersistSampleRow, 0)
	for _, platformResult := range scanResult.PlatformResults {
		for _, sample := range llm.PromptResultsToPersistSamples(platformResult.PromptResults, platformResult.Platform, contextData.BrandName, sampledAt) {
			rows = append(rows, store.PersistSampleRow{
				WorkspaceID:     contextData.WorkspaceID,
				PromptText:      sample.Prompt,
				Topic:           sample.Topic,
				Platform:        sample.Platform,
				SampleDate:      sampleDate,
				SampleSlot:      sampleSlot,
				SampleIndex:     1,
				SampledAt:       sampledAt,
				BrandMentioned:  sample.BrandMentioned,
				Position:        sample.Position,
				Indeterminate:   sample.Indeterminate,
				CitedURLs:       sample.CitedURLs,
				CompetitorNames: sample.CompetitorNames,
				ScoreVersion:    visibility.ScoreVersion,
			})
		}
	}
	if len(rows) > 0 {
		_, _ = s.store.PersistVisibilitySamples(ctx, rows)
	}

	return s.dashboard.LoadDashboard(ctx, contextData.WorkspaceSlug, userID, 7)
}

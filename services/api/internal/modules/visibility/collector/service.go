package collector

import (
	"context"
	"fmt"
	"time"

	"github.com/theaeo/api/internal/config"
	"github.com/theaeo/api/internal/llm"
	"github.com/theaeo/api/internal/store"
	"github.com/theaeo/api/internal/modules/visibility/domain"
)

const (
	samplesPerDayDefault = 2
	samplesWarmupDays    = 2
	samplesWarmupCount   = 3
)

type Service struct {
	store   *store.Client
	scanner *llm.Scanner
	cfg     config.Config
}

func New(storeClient *store.Client, scanner *llm.Scanner, cfg config.Config) *Service {
	return &Service{store: storeClient, scanner: scanner, cfg: cfg}
}

func (s *Service) CollectAll(ctx context.Context) (map[string]int, error) {
	workspaceIDs, err := s.store.ListActiveWorkspaceIDs(ctx)
	if err != nil {
		return nil, err
	}

	samplesWritten := 0
	failures := 0
	for _, workspaceID := range workspaceIDs {
		result, err := s.CollectWorkspace(ctx, workspaceID, "")
		if err != nil {
			failures++
			continue
		}
		samplesWritten += result["samplesWritten"]
		failures += result["failures"]
	}

	return map[string]int{
		"workspaces":     len(workspaceIDs),
		"samplesWritten": samplesWritten,
		"failures":       failures,
	}, nil
}

func (s *Service) CollectWorkspace(ctx context.Context, workspaceID, slotOverride string) (map[string]int, error) {
	contextData, err := s.store.GetWorkspaceScanContextByID(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	if contextData == nil {
		return nil, fmt.Errorf("workspace is not configured for sample collection")
	}

	monthlyCount, err := s.store.CountMonthlySamples(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	if monthlyCount >= s.cfg.MonthlyCallBudget {
		return map[string]int{"samplesWritten": 0, "failures": 0}, nil
	}

	now := time.Now().UTC()
	sampleDate := now.Format("2006-01-02")
	sampleSlot := slotOverride
	if sampleSlot == "" {
		sampleSlot = currentSampleSlot(now)
	}

	promptMeta, err := s.store.ListPromptMeta(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	createdAtByPrompt := map[string]string{}
	for _, row := range promptMeta {
		key := row.PromptText
		if _, ok := createdAtByPrompt[key]; !ok {
			createdAtByPrompt[key] = row.CreatedAt
		}
	}

	prompts := make([]llm.DiscoveryPrompt, 0)
	for _, text := range contextData.PromptTexts {
		if len(prompts) >= s.cfg.MaxPromptsPerScan {
			break
		}
		createdAt := createdAtByPrompt[text]
		if createdAt == "" {
			createdAt = now.Format(time.RFC3339)
		}
		prompts = append(prompts, llm.DiscoveryPrompt{
			Topic:  llm.PromptTopicLabel(text),
			Prompt: text,
		})
		_ = createdAt
	}
	if len(prompts) == 0 {
		return map[string]int{"samplesWritten": 0, "failures": 0}, nil
	}

	configured := s.scanner.EnabledPlatforms()
	tracked := visibility.TrackedPlatforms
	failures := 0
	persistRows := make([]store.PersistSampleRow, 0)

	for _, platform := range tracked {
		if !contains(configured, platform) {
			continue
		}
		for _, prompt := range prompts {
			createdAt := createdAtByPrompt[prompt.Prompt]
			if createdAt == "" {
				createdAt = now.Format(time.RFC3339)
			}
			totalDaily := samplesNeededForPrompt(createdAt, now)
			runs := runsForPromptInSlot(totalDaily, sampleSlot)
			for runIndex := 1; runIndex <= runs; runIndex++ {
				platformResults, err := s.scanner.RunMultiPlatformScan(ctx, []string{platform}, contextData.BrandName, contextData.Industry, []llm.DiscoveryPrompt{prompt})
				if err != nil {
					failures++
					_ = s.store.LogSampleFailure(ctx, struct {
						WorkspaceID  string
						Platform     string
						PromptText   string
						SampleDate   string
						SampleSlot   string
						ErrorCode    string
						ErrorMessage string
					}{
						WorkspaceID:  workspaceID,
						Platform:     platform,
						PromptText:   prompt.Prompt,
						SampleDate:   sampleDate,
						SampleSlot:   sampleSlot,
						ErrorCode:    "collection_failed",
						ErrorMessage: err.Error(),
					})
					continue
				}
				sampledAt := now.Format(time.RFC3339)
				for _, row := range platformResults {
					for _, sample := range llm.PromptResultsToPersistSamples(row.PromptResults, row.Platform, contextData.BrandName, sampledAt) {
						persistRows = append(persistRows, store.PersistSampleRow{
							WorkspaceID:     workspaceID,
							PromptText:      sample.Prompt,
							Topic:           sample.Topic,
							Platform:        sample.Platform,
							SampleDate:      sampleDate,
							SampleSlot:      sampleSlot,
							SampleIndex:     runIndex,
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
			}
		}
	}

	if len(persistRows) == 0 {
		return map[string]int{"samplesWritten": 0, "failures": failures}, nil
	}
	inserted, err := s.store.PersistVisibilitySamples(ctx, persistRows)
	if err != nil {
		return nil, err
	}
	return map[string]int{"samplesWritten": inserted, "failures": failures}, nil
}

func currentSampleSlot(now time.Time) string {
	if now.UTC().Hour() < 12 {
		return "morning"
	}
	return "evening"
}

func samplesNeededForPrompt(createdAt string, now time.Time) int {
	created, err := time.Parse(time.RFC3339, createdAt)
	if err != nil {
		return samplesPerDayDefault
	}
	ageDays := int(now.Sub(created).Hours() / 24)
	if ageDays < samplesWarmupDays {
		return samplesWarmupCount
	}
	return samplesPerDayDefault
}

func runsForPromptInSlot(totalDaily int, slot string) int {
	if totalDaily <= samplesPerDayDefault {
		return 1
	}
	if slot == "morning" {
		return 2
	}
	return 1
}

func contains(values []string, target string) bool {
	for _, value := range values {
		if value == target {
			return true
		}
	}
	return false
}

package llm

import (
	"context"
	"fmt"
	"strings"

	"github.com/theaeo/api/internal/config"
	"github.com/theaeo/api/internal/modules/visibility/domain"
)

type Scanner struct {
	cfg    config.Config
	client *Client
}

func NewScanner(cfg config.Config, client *Client) *Scanner {
	return &Scanner{cfg: cfg, client: client}
}

func (s *Scanner) EnabledPlatforms() []string {
	out := make([]string, 0, 2)
	if s.cfg.OpenAIConfigured() {
		out = append(out, "chatgpt")
	}
	if s.cfg.AnthropicConfigured() {
		out = append(out, "claude")
	}
	return out
}

func (s *Scanner) RunMultiPlatformScan(ctx context.Context, platforms []string, brandName, category string, prompts []DiscoveryPrompt) ([]PlatformScanResult, error) {
	results := make([]PlatformScanResult, 0, len(platforms))
	for _, platform := range platforms {
		switch platform {
		case "chatgpt":
			if !s.cfg.OpenAIConfigured() {
				continue
			}
			result, err := s.runPlatform(ctx, "chatgpt", s.cfg.OpenAIModel, brandName, category, prompts, s.client.RunOpenAIScan)
			if err != nil {
				return nil, err
			}
			results = append(results, result)
		case "claude":
			if !s.cfg.AnthropicConfigured() {
				continue
			}
			result, err := s.runPlatform(ctx, "claude", s.cfg.AnthropicModel, brandName, category, prompts, s.client.RunAnthropicScan)
			if err != nil {
				return nil, err
			}
			results = append(results, result)
		}
	}
	if len(results) == 0 {
		return nil, fmt.Errorf("no configured LLM platforms available for scan")
	}
	return results, nil
}

type scanFn func(context.Context, string, string, []DiscoveryPrompt) ([]PromptResult, error)

func (s *Scanner) runPlatform(ctx context.Context, platform, model, brandName, category string, prompts []DiscoveryPrompt, run scanFn) (PlatformScanResult, error) {
	promptResults, err := run(ctx, brandName, category, prompts)
	if err != nil {
		return PlatformScanResult{}, err
	}
	breakdown := ComputeScoreFromPromptResults(promptResults, platform, brandName, visibility.ScoreVersion)
	topCompetitors := AggregateCompetitors(promptResults, brandName)
	missingTopics := make([]string, 0)
	for _, row := range promptResults {
		if !row.Mentioned {
			missingTopics = append(missingTopics, row.Topic)
		}
	}
	return PlatformScanResult{
		Platform:       platform,
		Model:          model,
		PromptCount:    len(promptResults),
		Score:          breakdown.TotalScore,
		MentionRate:    breakdown.MentionRate,
		AvgPosition:    breakdown.AvgPosition,
		Sentiment:      breakdown.SentimentLabel,
		TopCompetitors: topCompetitors,
		MissingTopics:  missingTopics,
		WhyThisScore:   BuildWhyThisScore(breakdown),
		PromptResults:  promptResults,
	}, nil
}

func (s *Scanner) ExecuteWorkspaceScan(ctx context.Context, brandInput, brandName, category string, promptTexts []string) (ScanResult, error) {
	if len(promptTexts) == 0 {
		return ScanResult{}, fmt.Errorf("at least one prompt is required")
	}
	if len(promptTexts) > s.cfg.MaxPromptsPerScan {
		promptTexts = promptTexts[:s.cfg.MaxPromptsPerScan]
	}

	prompts := make([]DiscoveryPrompt, 0, len(promptTexts))
	for _, text := range promptTexts {
		prompts = append(prompts, DiscoveryPrompt{
			Topic:  PromptTopicLabel(text),
			Prompt: text,
		})
	}

	platforms := s.EnabledPlatforms()
	platformResults, err := s.RunMultiPlatformScan(ctx, platforms, brandName, category, prompts)
	if err != nil {
		return ScanResult{}, err
	}

	breakdown := ComputeScoreAcrossPlatforms(platformResults, brandName, visibility.ScoreVersion)
	topCompetitors := AggregateCompetitors(flattenPromptResults(platformResults), brandName)
	missingTopics := make([]string, 0)
	for _, row := range flattenPromptResults(platformResults) {
		if !row.Mentioned {
			missingTopics = append(missingTopics, row.Topic)
		}
	}

	labels := activePlatformLabels(s.cfg)
	disclaimer := fmt.Sprintf("Estimated AI visibility scan using %s. Results vary by prompt and are not guaranteed search rankings.", strings.Join(labels, ", "))

	return ScanResult{
		BrandName:       brandName,
		Category:        category,
		Model:           platformResults[0].Model,
		PromptCount:     len(prompts),
		Score:           breakdown.TotalScore,
		MentionRate:     breakdown.MentionRate,
		AvgPosition:     breakdown.AvgPosition,
		Sentiment:       breakdown.SentimentLabel,
		TopCompetitors:  topCompetitors,
		MissingTopics:   missingTopics,
		WhyThisScore:    BuildWhyThisScore(breakdown),
		PromptResults:   flattenPromptResults(platformResults),
		PlatformResults: platformResults,
		Disclaimer:      disclaimer,
	}, nil
}

func flattenPromptResults(platformResults []PlatformScanResult) []PromptResult {
	out := make([]PromptResult, 0)
	for _, row := range platformResults {
		out = append(out, row.PromptResults...)
	}
	return out
}

func activePlatformLabels(cfg config.Config) []string {
	labels := visibility.ActivePlatformLabels(cfg.OpenAIConfigured(), cfg.AnthropicConfigured())
	if len(labels) == 0 {
		return []string{"ChatGPT"}
	}
	return labels
}

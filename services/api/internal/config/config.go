package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	Port                   string
	SupabaseURL            string
	SupabaseServiceKey     string
	AllowedOrigins         []string
	CronSecret             string
	MonthlyCallBudget      int
	OpenAIAPIKey           string
	OpenAIModel            string
	OpenAIConcurrency      int
	OpenAIMaxRetries       int
	AnthropicAPIKey        string
	AnthropicModel         string
	AnthropicConcurrency   int
	AnthropicMaxRetries    int
	MaxPromptsPerScan      int
	MaxTokensPerPrompt     int
}

func Load() (Config, error) {
	loadLocalEnvFiles()

	supabaseURL := strings.TrimSpace(os.Getenv("SUPABASE_URL"))
	if supabaseURL == "" {
		supabaseURL = strings.TrimSpace(os.Getenv("NEXT_PUBLIC_SUPABASE_URL"))
	}
	serviceKey := strings.TrimSpace(os.Getenv("SUPABASE_SERVICE_ROLE_KEY"))
	if supabaseURL == "" || serviceKey == "" {
		return Config{}, fmt.Errorf("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")
	}

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}

	origins := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS"))
	var allowed []string
	if origins == "" {
		allowed = []string{"http://localhost:3000"}
	} else {
		for _, part := range strings.Split(origins, ",") {
			if trimmed := strings.TrimSpace(part); trimmed != "" {
				allowed = append(allowed, trimmed)
			}
		}
	}

	openAIKey := strings.TrimSpace(os.Getenv("OPENAI_API_KEY"))
	anthropicKey := strings.TrimSpace(os.Getenv("ANTHROPIC_API_KEY"))

	return Config{
		Port:                 port,
		SupabaseURL:          strings.TrimRight(supabaseURL, "/"),
		SupabaseServiceKey:   serviceKey,
		AllowedOrigins:       allowed,
		CronSecret:           strings.TrimSpace(os.Getenv("VISIBILITY_CRON_SECRET")),
		MonthlyCallBudget:    parsePositiveInt(os.Getenv("VISIBILITY_MONTHLY_CALL_BUDGET"), 4500),
		OpenAIAPIKey:         openAIKey,
		OpenAIModel:          envOr("OPENAI_MODEL", "gpt-4.1-mini"),
		OpenAIConcurrency:    parsePositiveInt(os.Getenv("OPENAI_CONCURRENCY"), 1),
		OpenAIMaxRetries:     parsePositiveInt(os.Getenv("OPENAI_MAX_RETRIES"), 3),
		AnthropicAPIKey:      anthropicKey,
		AnthropicModel:       envOr("ANTHROPIC_MODEL", "claude-sonnet-4-6"),
		AnthropicConcurrency: parsePositiveInt(os.Getenv("ANTHROPIC_CONCURRENCY"), 1),
		AnthropicMaxRetries:  parsePositiveInt(os.Getenv("ANTHROPIC_MAX_RETRIES"), 3),
		MaxPromptsPerScan:    parsePositiveInt(os.Getenv("MAX_PROMPTS_PER_SCAN"), 10),
		MaxTokensPerPrompt:   parsePositiveInt(os.Getenv("MAX_TOKENS_PER_PROMPT"), 400),
	}, nil
}

func (c Config) OpenAIConfigured() bool {
	return c.OpenAIAPIKey != ""
}

func (c Config) AnthropicConfigured() bool {
	return c.AnthropicAPIKey != ""
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func parsePositiveInt(raw string, fallback int) int {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(raw)
	if err != nil || parsed <= 0 {
		return fallback
	}
	return parsed
}

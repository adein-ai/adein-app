package llm

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/theaeo/api/internal/config"
)

type Client struct {
	cfg    config.Config
	client *http.Client
}

func NewClient(cfg config.Config) *Client {
	return &Client{
		cfg:    cfg,
		client: &http.Client{Timeout: 120 * time.Second},
	}
}

func (c *Client) RunOpenAIScan(ctx context.Context, brandName, category string, prompts []DiscoveryPrompt) ([]PromptResult, error) {
	if !c.cfg.OpenAIConfigured() {
		return nil, fmt.Errorf("OpenAI API key is not configured")
	}
	return runWithConcurrency(prompts, c.cfg.OpenAIConcurrency, func(item DiscoveryPrompt) (PromptResult, error) {
		return c.analyzeOpenAI(ctx, brandName, category, item)
	})
}

func (c *Client) analyzeOpenAI(ctx context.Context, brandName, category string, item DiscoveryPrompt) (PromptResult, error) {
	system := BuildVisibilitySystemPrompt("ChatGPT", brandName, category)
	payload := map[string]any{
		"model":       c.cfg.OpenAIModel,
		"temperature": 0.3,
		"max_tokens":  c.cfg.MaxTokensPerPrompt,
		"response_format": map[string]string{
			"type": "json_object",
		},
		"messages": []map[string]string{
			{"role": "system", "content": system},
			{"role": "user", "content": item.Prompt},
		},
	}

	var lastErr error
	for attempt := 0; attempt <= c.cfg.OpenAIMaxRetries; attempt++ {
		body, status, retryAfter, err := c.postJSON(ctx, "https://api.openai.com/v1/chat/completions", map[string]string{
			"Authorization": "Bearer " + c.cfg.OpenAIAPIKey,
		}, payload)
		if err != nil {
			return PromptResult{}, err
		}
		if status >= 300 {
			reqErr := buildOpenAIError(status, string(body))
			lastErr = reqErr
			if !reqErr.Retryable || attempt == c.cfg.OpenAIMaxRetries {
				return PromptResult{}, reqErr
			}
			time.Sleep(retryDelay(attempt, retryAfter))
			continue
		}

		var parsed struct {
			Choices []struct {
				Message struct {
					Content string `json:"content"`
				} `json:"message"`
			} `json:"choices"`
		}
		if err := json.Unmarshal(body, &parsed); err != nil {
			return PromptResult{}, err
		}
		if len(parsed.Choices) == 0 || parsed.Choices[0].Message.Content == "" {
			return PromptResult{}, fmt.Errorf("empty response from OpenAI")
		}
		return ParseAnalysisJSON(parsed.Choices[0].Message.Content, item)
	}
	if lastErr != nil {
		return PromptResult{}, lastErr
	}
	return PromptResult{}, fmt.Errorf("OpenAI request failed")
}

func (c *Client) RunAnthropicScan(ctx context.Context, brandName, category string, prompts []DiscoveryPrompt) ([]PromptResult, error) {
	if !c.cfg.AnthropicConfigured() {
		return nil, fmt.Errorf("Anthropic API key is not configured")
	}
	return runWithConcurrency(prompts, c.cfg.AnthropicConcurrency, func(item DiscoveryPrompt) (PromptResult, error) {
		return c.analyzeAnthropic(ctx, brandName, category, item)
	})
}

func (c *Client) analyzeAnthropic(ctx context.Context, brandName, category string, item DiscoveryPrompt) (PromptResult, error) {
	system := BuildVisibilitySystemPrompt("Claude", brandName, category)
	payload := map[string]any{
		"model":       c.cfg.AnthropicModel,
		"max_tokens":  c.cfg.MaxTokensPerPrompt,
		"temperature": 0.3,
		"system":      system,
		"messages": []map[string]string{
			{"role": "user", "content": item.Prompt},
		},
	}

	var lastErr error
	for attempt := 0; attempt <= c.cfg.AnthropicMaxRetries; attempt++ {
		body, status, retryAfter, err := c.postJSON(ctx, "https://api.anthropic.com/v1/messages", map[string]string{
			"x-api-key":         c.cfg.AnthropicAPIKey,
			"anthropic-version": "2023-06-01",
		}, payload)
		if err != nil {
			return PromptResult{}, err
		}
		if status >= 300 {
			reqErr := buildAnthropicError(status, string(body))
			lastErr = reqErr
			if !reqErr.Retryable || attempt == c.cfg.AnthropicMaxRetries {
				return PromptResult{}, reqErr
			}
			time.Sleep(retryDelay(attempt, retryAfter))
			continue
		}

		var parsed struct {
			Content []struct {
				Type string `json:"type"`
				Text string `json:"text"`
			} `json:"content"`
		}
		if err := json.Unmarshal(body, &parsed); err != nil {
			return PromptResult{}, err
		}
		content := ""
		for _, block := range parsed.Content {
			if block.Type == "text" {
				content = block.Text
				break
			}
		}
		content = strings.TrimSpace(content)
		if content == "" {
			return PromptResult{}, fmt.Errorf("empty response from Anthropic")
		}
		start := strings.Index(content, "{")
		end := strings.LastIndex(content, "}")
		if start < 0 || end <= start {
			return PromptResult{}, fmt.Errorf("failed to parse Anthropic JSON response")
		}
		return ParseAnalysisJSON(string(content[start:end+1]), item)
	}
	if lastErr != nil {
		return PromptResult{}, lastErr
	}
	return PromptResult{}, fmt.Errorf("Anthropic request failed")
}

func (c *Client) postJSON(ctx context.Context, url string, headers map[string]string, payload any) ([]byte, int, string, error) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return nil, 0, "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(raw))
	if err != nil {
		return nil, 0, "", err
	}
	req.Header.Set("Content-Type", "application/json")
	for key, value := range headers {
		req.Header.Set(key, value)
	}

	resp, err := c.client.Do(req)
	if err != nil {
		return nil, 0, "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, 0, "", err
	}
	return body, resp.StatusCode, resp.Header.Get("retry-after"), nil
}

func buildOpenAIError(status int, body string) *RequestError {
	msg := body
	var parsed struct {
		Error struct {
			Message string `json:"message"`
			Code    string `json:"code"`
		} `json:"error"`
	}
	_ = json.Unmarshal([]byte(body), &parsed)
	if parsed.Error.Message != "" {
		msg = parsed.Error.Message
	}
	retryable := status == 429 && parsed.Error.Code == "rate_limit_exceeded"
	if status == 401 {
		msg = "Invalid OpenAI API key. Check OPENAI_API_KEY"
	}
	return &RequestError{Provider: "OpenAI", Message: msg, Status: status, Code: parsed.Error.Code, Retryable: retryable}
}

func buildAnthropicError(status int, body string) *RequestError {
	msg := body
	var parsed struct {
		Type  string `json:"type"`
		Error struct {
			Type    string `json:"type"`
			Message string `json:"message"`
		} `json:"error"`
	}
	_ = json.Unmarshal([]byte(body), &parsed)
	if parsed.Error.Message != "" {
		msg = parsed.Error.Message
	}
	code := parsed.Error.Type
	if code == "" {
		code = parsed.Type
	}
	retryable := status == 429 || status == 529 || code == "overloaded_error"
	if status == 401 {
		msg = "Invalid Anthropic API key. Check ANTHROPIC_API_KEY"
	}
	return &RequestError{Provider: "Anthropic", Message: msg, Status: status, Code: code, Retryable: retryable}
}

func retryDelay(attempt int, retryAfter string) time.Duration {
	if seconds, err := strconv.Atoi(strings.TrimSpace(retryAfter)); err == nil && seconds > 0 {
		return time.Duration(seconds) * time.Second
	}
	ms := 1000 * (1 << attempt)
	if ms > 30000 {
		ms = 30000
	}
	return time.Duration(ms) * time.Millisecond
}


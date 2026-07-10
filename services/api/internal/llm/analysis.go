package llm

import (
	"encoding/json"
	"fmt"
	"strings"
)

var validSentiments = map[string]struct{}{
	"positive": {},
	"neutral":  {},
	"mixed":    {},
	"negative": {},
}

type analysisJSON struct {
	AnswerSummary string   `json:"answer_summary"`
	Mentioned     bool     `json:"mentioned"`
	Position      *float64 `json:"position"`
	Sentiment     string   `json:"sentiment"`
	Competitors   []string `json:"competitors"`
	Evidence      string   `json:"evidence"`
	CitedURLs     []string `json:"cited_urls"`
}

func BuildVisibilitySystemPrompt(platformLabel, brandName, category string) string {
	return fmt.Sprintf(`You simulate how %s answers real user discovery questions.
Answer the user's question naturally for the category "%s".
Mention real brands when appropriate.
Then analyze visibility for the target brand "%s" in your answer.
Return ONLY valid JSON with keys:
answer_summary (2-3 sentences: how you answered the question),
mentioned (boolean), position (number 1-10 or null if not in a ranked list),
sentiment (positive|neutral|mixed|negative), competitors (string array of brand names only, max 8),
evidence (one short sentence on target brand visibility in your answer),
cited_urls (string array of full https URLs referenced in your answer, max 10)`, platformLabel, category, brandName)
}

func ParseAnalysisJSON(content string, item DiscoveryPrompt) (PromptResult, error) {
	var parsed analysisJSON
	if err := json.Unmarshal([]byte(content), &parsed); err != nil {
		return PromptResult{}, fmt.Errorf("failed to parse LLM JSON response")
	}

	competitors := filterStrings(parsed.Competitors)
	citedURLs := filterStrings(parsed.CitedURLs)
	sentiment := "neutral"
	if _, ok := validSentiments[strings.ToLower(parsed.Sentiment)]; ok {
		sentiment = strings.ToLower(parsed.Sentiment)
	}

	var position *float64
	if parsed.Position != nil && *parsed.Position > 0 {
		position = parsed.Position
	}

	answerSummary := parsed.AnswerSummary
	if len(answerSummary) > 500 {
		answerSummary = answerSummary[:500]
	}
	evidence := parsed.Evidence
	if len(evidence) > 300 {
		evidence = evidence[:300]
	}

	return PromptResult{
		Prompt:        item.Prompt,
		Topic:         item.Topic,
		Mentioned:     parsed.Mentioned,
		Position:      position,
		Sentiment:     sentiment,
		Competitors:   competitors,
		CitedURLs:     citedURLs,
		AnswerSummary: answerSummary,
		Evidence:      evidence,
	}, nil
}

func filterStrings(values []string) []string {
	out := make([]string, 0, len(values))
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			out = append(out, value)
		}
	}
	return out
}

func PromptTopicLabel(promptText string) string {
	trimmed := strings.TrimSpace(promptText)
	if len(trimmed) <= 56 {
		return trimmed
	}
	return trimmed[:53] + "..."
}

func runWithConcurrency[T any, R any](items []T, limit int, fn func(T) (R, error)) ([]R, error) {
	if len(items) == 0 {
		return nil, nil
	}
	if limit <= 0 {
		limit = 1
	}
	if limit > len(items) {
		limit = len(items)
	}

	type result struct {
		index int
		value R
		err   error
	}

	jobs := make(chan int)
	results := make(chan result, len(items))

	for worker := 0; worker < limit; worker++ {
		go func() {
			for index := range jobs {
				value, err := fn(items[index])
				results <- result{index: index, value: value, err: err}
			}
		}()
	}

	for i := range items {
		jobs <- i
	}
	close(jobs)

	output := make([]R, len(items))
	for i := 0; i < len(items); i++ {
		res := <-results
		if res.err != nil {
			return nil, res.err
		}
		output[res.index] = res.value
	}
	return output, nil
}

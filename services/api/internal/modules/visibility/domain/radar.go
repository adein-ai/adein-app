package visibility

import (
	"fmt"
	"sort"
	"strings"
)

var radarAxes = []RadarAxis{
	{Key: "visibility", Label: "Visibility", Description: "Overall AI visibility score across prompts"},
	{Key: "topics", Label: "Topics", Description: "Share of prompt topics where the brand appears"},
	{Key: "position", Label: "Position", Description: "Ranking strength when mentioned in AI answers"},
	{Key: "sentiment", Label: "Sentiment", Description: "Tone of AI mentions when your brand appears"},
	{Key: "share", Label: "Voice", Description: "Share of mentions vs all tracked brands"},
}

var competitorRadarColors = []string{"#2563EB", "#D97706", "#DC2626", "#7C3AED", "#0891B2"}

func BuildPromptAnalysisRows(rows []PromptResultRow) []PromptAnalysisRow {
	out := make([]PromptAnalysisRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, PromptAnalysisRow{
			ID:            row.ID,
			Platform:      row.Platform,
			Prompt:        row.Prompt,
			Topic:         row.Topic,
			Score:         ComputePromptScore(row.Mentioned, row.Position),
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

func BuildCitations(rows []CitationDBRow) []CitationRow {
	type agg struct {
		id        string
		domain    string
		path      string
		owned     bool
		platforms map[string]struct{}
		count     int
	}
	byKey := make(map[string]*agg)
	for _, row := range rows {
		domain := strings.TrimSpace(row.Domain)
		if domain == "" {
			continue
		}
		path := row.URLPath
		if path == "" {
			path = "/"
		}
		key := domain + "|" + path
		item, ok := byKey[key]
		if !ok {
			item = &agg{
				id:        row.ID,
				domain:    domain,
				path:      path,
				owned:     row.IsOwned,
				platforms: make(map[string]struct{}),
			}
			byKey[key] = item
		}
		chip := PlatformChip[row.Platform]
		if chip == "" {
			chip = strings.ToUpper(row.Platform)
		}
		if chip != "" {
			item.platforms[chip] = struct{}{}
		}
		item.count += row.CitationCount
	}

	out := make([]CitationRow, 0, len(byKey))
	for _, item := range byKey {
		platforms := make([]string, 0, len(item.platforms))
		for platform := range item.platforms {
			platforms = append(platforms, platform)
		}
		sort.Strings(platforms)
		out = append(out, CitationRow{
			ID:        item.id,
			Domain:    item.domain,
			Path:      item.path,
			URL:       buildCitationURL(item.domain, item.path),
			Owned:     item.owned,
			Platforms: platforms,
			Count:     item.count,
		})
	}

	sort.Slice(out, func(i, j int) bool { return out[i].Count > out[j].Count })
	if len(out) > 8 {
		out = out[:8]
	}
	return out
}

func BuildCompetitorRadar(input struct {
	BrandName          string
	Score              float64
	PromptMentionCount int
	AvgPosition        *float64
	TotalPrompts       int
	Competitors        []Competitor
	Breakdown          map[string]any
	PromptRows         []PromptResultRow
}) Radar {
	allMentions := input.PromptMentionCount
	for _, competitor := range input.Competitors {
		allMentions += competitor.Count
	}

	brandValues := []*int{
		intPtr(int(input.Score + 0.5)),
		breakdownPct(input.Breakdown, "coveragePoints", 10, topicCoverageForEntity(input.PromptRows, input.BrandName, true)),
		breakdownPct(input.Breakdown, "positionPoints", 30, positionStrengthFromAvg(input.AvgPosition)),
		breakdownPct(input.Breakdown, "sentimentPoints", 30, 0),
		intPtr(pct(input.PromptMentionCount, allMentions)),
	}

	series := []RadarSeries{{
		Name:     input.BrandName,
		Initials: fallback(Initials(input.BrandName), "ME"),
		Color:    "#138A7E",
		IsYou:    true,
		Values:   brandValues,
	}}

	for i, competitor := range input.Competitors {
		if i >= 3 {
			break
		}
		name := NormalizeCompetitorName(competitor.Name)
		color := competitorRadarColors[i]
		if color == "" {
			color = competitorRadarColors[len(competitorRadarColors)-1]
		}
		series = append(series, RadarSeries{
			Name:     name,
			Initials: fallback(Initials(name), "CP"),
			Color:    color,
			Values: []*int{
				intPtr(pct(competitor.Count, input.TotalPrompts)),
				intPtr(topicCoverageForEntity(input.PromptRows, name, false)),
				nil,
				nil,
				intPtr(pct(competitor.Count, allMentions)),
			},
		})
	}

	return Radar{Axes: radarAxes, Series: series}
}

func PrimaryPlatformPromptRows(rows []PromptResultRow) []PromptResultRow {
	chatgpt := make([]PromptResultRow, 0)
	claude := make([]PromptResultRow, 0)
	for _, row := range rows {
		if row.Platform == "" || row.Platform == "chatgpt" {
			chatgpt = append(chatgpt, row)
		} else if row.Platform == "claude" {
			claude = append(claude, row)
		}
	}
	if len(chatgpt) > 0 {
		return chatgpt
	}
	if len(claude) > 0 {
		return claude
	}
	return rows
}

func buildCitationURL(domain, path string) string {
	if path == "" {
		path = "/"
	}
	if strings.HasPrefix(path, "http://") || strings.HasPrefix(path, "https://") {
		return path
	}
	if !strings.HasPrefix(path, "/") {
		path = "/" + path
	}
	return fmt.Sprintf("https://%s%s", domain, path)
}

func pct(part, total int) int {
	if total <= 0 {
		return 0
	}
	return int(float64(part)/float64(total)*100 + 0.5)
}

func positionStrengthFromAvg(avgPosition *float64) int {
	if avgPosition == nil {
		return 0
	}
	value := int(100 - (*avgPosition-1)*20 + 0.5)
	if value < 0 {
		return 0
	}
	if value > 100 {
		return 100
	}
	return value
}

func topicCoverageForEntity(rows []PromptResultRow, name string, isBrand bool) int {
	topics := make(map[string]struct{})
	for _, row := range rows {
		topic := row.Topic
		if topic == "" {
			topic = "General"
		}
		topics[topic] = struct{}{}
	}
	if len(topics) == 0 {
		return 0
	}
	covered := make(map[string]struct{})
	normalized := strings.ToLower(NormalizeCompetitorName(name))
	for _, row := range rows {
		topic := row.Topic
		if topic == "" {
			topic = "General"
		}
		matches := false
		if isBrand {
			matches = row.Mentioned
		} else {
			for _, competitor := range row.Competitors {
				if strings.ToLower(NormalizeCompetitorName(competitor)) == normalized {
					matches = true
					break
				}
			}
		}
		if matches {
			covered[topic] = struct{}{}
		}
	}
	return pct(len(covered), len(topics))
}

func breakdownPct(breakdown map[string]any, key string, max int, fallback int) *int {
	if breakdown == nil {
		if fallback == 0 {
			return nil
		}
		return intPtr(fallback)
	}
	raw, ok := breakdown[key]
	if !ok {
		if fallback == 0 {
			return nil
		}
		return intPtr(fallback)
	}
	switch v := raw.(type) {
	case float64:
		return intPtr(pct(int(v+0.5), max))
	case int:
		return intPtr(pct(v, max))
	default:
		if fallback == 0 {
			return nil
		}
		return intPtr(fallback)
	}
}

func intPtr(v int) *int {
	return &v
}

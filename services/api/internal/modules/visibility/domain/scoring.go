package visibility

import (
	"math"
	"strings"
)

func NormalizeName(name string) string {
	return strings.Join(strings.Fields(strings.TrimSpace(name)), " ")
}

func NormalizeCompetitorName(name string) string {
	return NormalizeName(name)
}

func HarmonicPositionScore(position float64) float64 {
	if position <= 0 || math.IsNaN(position) || math.IsInf(position, 0) {
		return 0
	}
	return 100 / position
}

func ComputeMentionRate(mentionedCount, eligibleCount int) float64 {
	if eligibleCount <= 0 {
		return 0
	}
	return (float64(mentionedCount) / float64(eligibleCount)) * 100
}

func ComputePositionQuality(positions []float64) float64 {
	if len(positions) == 0 {
		return 0
	}
	total := 0.0
	for _, position := range positions {
		total += HarmonicPositionScore(position)
	}
	return total / float64(len(positions))
}

func ComputeLLMCoverage(llmsWithMention, trackedLLMCount int) float64 {
	if trackedLLMCount <= 0 {
		return 0
	}
	return (float64(llmsWithMention) / float64(trackedLLMCount)) * 100
}

func ComputeCompositeScore(components Components) float64 {
	raw := components.MentionRate*WeightMention +
		components.PositionQuality*WeightPosition +
		components.LLMCoverage*WeightLLMCoverage
	return math.Round(raw*10) / 10
}

func ComputePromptScore(mentioned bool, position *float64) int {
	if !mentioned || position == nil || *position <= 0 {
		if mentioned {
			return 50
		}
		return 0
	}
	return int(math.Round(HarmonicPositionScore(*position)))
}

func CompetitorMentionedInSample(sample SampleInput, competitorName string) bool {
	if sample.Indeterminate {
		return false
	}
	target := strings.ToLower(NormalizeName(competitorName))
	for _, name := range sample.CompetitorNames {
		if strings.ToLower(NormalizeName(name)) == target {
			return true
		}
	}
	return false
}

func Initials(name string) string {
	parts := strings.Fields(strings.TrimSpace(name))
	if len(parts) == 0 {
		return ""
	}
	if len(parts) == 1 {
		if len(parts[0]) == 0 {
			return ""
		}
		return strings.ToUpper(string(parts[0][0]))
	}
	return strings.ToUpper(string(parts[0][0]) + string(parts[1][0]))
}

func TopicID(topic string) string {
	topic = strings.ToLower(strings.TrimSpace(topic))
	var b strings.Builder
	lastDash := false
	for _, r := range topic {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			lastDash = false
			continue
		}
		if !lastDash && b.Len() > 0 {
			b.WriteRune('-')
			lastDash = true
		}
	}
	out := strings.Trim(b.String(), "-")
	if out == "" {
		return "general"
	}
	return out
}

func LabelDate(isoOrDate string) string {
	if len(isoOrDate) >= 10 {
		// keep simple: Mon DD style via parsing YYYY-MM-DD prefix
		months := []string{"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"}
		month := isoOrDate[5:7]
		day := isoOrDate[8:10]
		idx := 0
		switch month {
		case "01":
			idx = 0
		case "02":
			idx = 1
		case "03":
			idx = 2
		case "04":
			idx = 3
		case "05":
			idx = 4
		case "06":
			idx = 5
		case "07":
			idx = 6
		case "08":
			idx = 7
		case "09":
			idx = 8
		case "10":
			idx = 9
		case "11":
			idx = 10
		case "12":
			idx = 11
		}
		return months[idx] + " " + day
	}
	return isoOrDate
}

func AllPlatformLabels() []string {
	out := make([]string, 0, len(PlatformOrder))
	for _, platform := range PlatformOrder {
		out = append(out, PlatformLabels[platform])
	}
	return out
}

func ActivePlatformIDs(openAIConfigured, anthropicConfigured bool) []string {
	out := make([]string, 0, 2)
	if openAIConfigured {
		out = append(out, "chatgpt")
	}
	if anthropicConfigured {
		out = append(out, "claude")
	}
	if len(out) == 0 {
		return []string{"chatgpt"}
	}
	return out
}

func ActivePlatformLabels(openAIConfigured, anthropicConfigured bool) []string {
	out := make([]string, 0, 2)
	if openAIConfigured {
		out = append(out, PlatformLabels["chatgpt"])
	}
	if anthropicConfigured {
		out = append(out, PlatformLabels["claude"])
	}
	if len(out) == 0 {
		return AllPlatformLabels()[:1]
	}
	return out
}

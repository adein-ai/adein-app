package visibility

import (
	"regexp"
	"strings"
)

var indeterminatePhrases = []string{
	"i don't know",
	"i do not know",
	"i cannot",
	"i can't",
	"no information",
	"don't have current",
	"do not have current",
	"unable to provide",
	"cannot provide",
}

type ParsedMention struct {
	Mentioned             bool
	Position              *float64
	Indeterminate         bool
	CitedWithoutMention   bool
	MentionWithoutCitation bool
}

func BuildAliasList(brandName string, extraAliases []string) []string {
	base := NormalizeName(brandName)
	seen := map[string]struct{}{}
	out := make([]string, 0, 1+len(extraAliases))

	appendAlias := func(raw string) {
		alias := NormalizeName(raw)
		if alias == "" {
			return
		}
		key := strings.ToLower(alias)
		if _, ok := seen[key]; ok {
			return
		}
		seen[key] = struct{}{}
		out = append(out, alias)
	}

	appendAlias(base)
	for _, raw := range extraAliases {
		appendAlias(raw)
	}
	return out
}

func IsIndeterminateResponse(text string) bool {
	trimmed := strings.TrimSpace(text)
	if len(trimmed) < IndeterminateMinLength {
		return true
	}
	lower := strings.ToLower(trimmed)
	for _, phrase := range indeterminatePhrases {
		if strings.Contains(lower, phrase) {
			return true
		}
	}
	return false
}

func ParseBrandMention(
	responseText string,
	aliases []string,
	citedURLs []string,
	llmMentioned bool,
	llmPosition *float64,
	competitorNames []string,
) ParsedMention {
	if IsIndeterminateResponse(responseText) {
		return ParsedMention{Indeterminate: true}
	}

	tiePosition := parseTiedListPosition(responseText, aliases)
	mentionPositions := findMentionPositions(responseText, aliases)
	mentionedByText := len(mentionPositions) > 0
	mentioned := mentionedByText || llmMentioned

	var position *float64
	if tiePosition != nil {
		position = tiePosition
	} else if llmPosition != nil && *llmPosition > 0 {
		position = llmPosition
	} else if mentionedByText {
		rank := rankByOrderOfMention(responseText, aliases, competitorNames)
		if rank == nil {
			one := 1.0
			position = &one
		} else {
			position = floatPtr(float64(*rank))
		}
	}

	citedWithoutMention := !mentioned && len(citedURLs) > 0 && aliasInURLs(aliases, citedURLs)
	mentionWithoutCitation := mentioned && len(citedURLs) == 0

	return ParsedMention{
		Mentioned:              mentioned,
		Position:               position,
		Indeterminate:          false,
		CitedWithoutMention:    citedWithoutMention,
		MentionWithoutCitation: mentionWithoutCitation,
	}
}

func CompetitorDaysOfData(samples []SampleInput, competitorName string) int {
	days := map[string]struct{}{}
	for _, sample := range samples {
		if sample.Indeterminate {
			continue
		}
		if !CompetitorMentionedInSample(sample, competitorName) {
			continue
		}
		if len(sample.SampledAt) >= 10 {
			days[sample.SampledAt[:10]] = struct{}{}
		}
	}
	return len(days)
}

func IsCompetitorColdStart(samples []SampleInput, competitorName string) bool {
	return CompetitorDaysOfData(samples, competitorName) < CompetitorColdStartDays
}

func NormalizeWindowDays(value int) int {
	switch value {
	case 30, 90:
		return value
	default:
		return 7
	}
}

func findMentionPositions(text string, aliases []string) []int {
	lower := strings.ToLower(text)
	positions := make([]int, 0)
	for _, alias := range aliases {
		pattern := regexp.MustCompile(`(?i)\b` + regexp.QuoteMeta(alias) + `\b`)
		for _, idx := range pattern.FindAllStringIndex(lower, -1) {
			positions = append(positions, idx[0])
		}
	}
	for i := 0; i < len(positions); i++ {
		for j := i + 1; j < len(positions); j++ {
			if positions[j] < positions[i] {
				positions[i], positions[j] = positions[j], positions[i]
			}
		}
	}
	return positions
}

func findFirstMentionIndex(text string, aliases []string) *int {
	positions := findMentionPositions(text, aliases)
	if len(positions) == 0 {
		return nil
	}
	return &positions[0]
}

func parseTiedListPosition(text string, aliases []string) *float64 {
	re := regexp.MustCompile(`(?i)([A-Za-z0-9][\w\s.&'-]{0,40})(?:\s*,\s*([A-Za-z0-9][\w\s.&'-]{0,40})){1,5}\s*\(equal\)`)
	match := re.FindString(text)
	if match == "" {
		return nil
	}
	segment := regexp.MustCompile(`(?i)\(equal\)`).ReplaceAllString(match, "")
	names := strings.Split(segment, ",")
	aliasSet := map[string]struct{}{}
	for _, alias := range aliases {
		aliasSet[strings.ToLower(NormalizeName(alias))] = struct{}{}
	}
	indices := make([]int, 0)
	for index, raw := range names {
		name := strings.ToLower(NormalizeName(raw))
		if _, ok := aliasSet[name]; ok {
			indices = append(indices, index+1)
		}
	}
	if len(indices) == 0 {
		return nil
	}
	total := 0
	for _, value := range indices {
		total += value
	}
	avg := float64(total) / float64(len(indices))
	return &avg
}

func rankByOrderOfMention(text string, brandAliases []string, competitorNames []string) *int {
	type entityMention struct {
		aliases    []string
		firstIndex int
	}
	entities := make([]entityMention, 0)

	if idx := findFirstMentionIndex(text, brandAliases); idx != nil {
		entities = append(entities, entityMention{aliases: brandAliases, firstIndex: *idx})
	}

	seen := map[string]struct{}{}
	for _, raw := range competitorNames {
		name := NormalizeName(raw)
		if name == "" {
			continue
		}
		key := strings.ToLower(name)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		if idx := findFirstMentionIndex(text, []string{name}); idx != nil {
			entities = append(entities, entityMention{aliases: []string{name}, firstIndex: *idx})
		}
	}

	if len(entities) == 0 {
		return nil
	}

	for i := 0; i < len(entities); i++ {
		for j := i + 1; j < len(entities); j++ {
			if entities[j].firstIndex < entities[i].firstIndex {
				entities[i], entities[j] = entities[j], entities[i]
			}
		}
	}

	brandKeys := map[string]struct{}{}
	for _, alias := range brandAliases {
		brandKeys[strings.ToLower(alias)] = struct{}{}
	}
	for i, entity := range entities {
		for _, alias := range entity.aliases {
			if _, ok := brandKeys[strings.ToLower(alias)]; ok {
				rank := i + 1
				return &rank
			}
		}
	}
	return nil
}

func aliasInURLs(aliases, citedURLs []string) bool {
	for _, alias := range aliases {
		lower := strings.ToLower(alias)
		for _, url := range citedURLs {
			if strings.Contains(strings.ToLower(url), lower) {
				return true
			}
		}
	}
	return false
}

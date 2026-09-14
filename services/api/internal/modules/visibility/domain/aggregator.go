package visibility

import (
	"time"
)

func AggregateVisibility(samples []SampleInput, options AggregateOptions) AggregateResult {
	now := time.Now().UTC()
	windowDays := options.WindowDays
	if windowDays <= 0 {
		windowDays = 7
	}
	trackedPlatforms := options.TrackedPlatforms
	if len(trackedPlatforms) == 0 {
		trackedPlatforms = TrackedPlatforms
	}
	trackedSet := make(map[string]struct{}, len(trackedPlatforms))
	for _, platform := range trackedPlatforms {
		trackedSet[platform] = struct{}{}
	}

	scoreVersion := options.ScoreVersion
	if scoreVersion == "" {
		scoreVersion = ScoreVersion
	}

	windowed := filterWindow(samples, windowDays, now)
	filtered := applyFilters(windowed, options.Filters)
	eligible := make([]SampleInput, 0, len(filtered))
	for _, sample := range filtered {
		if !sample.Indeterminate {
			eligible = append(eligible, sample)
		}
	}

	sampledAtValues := make([]string, 0, len(eligible))
	for _, sample := range eligible {
		sampledAtValues = append(sampledAtValues, sample.SampledAt)
	}
	daysOfData := CountDistinctDays(sampledAtValues, now)
	confidenceResult := ComputeConfidence(daysOfData, len(eligible))

	emptyComponents := Components{}
	if confidenceResult.Tier == ConfidenceLow && !(options.AllowSliceScore && len(eligible) > 0) {
		msg := confidenceResult.Message
		return AggregateResult{
			Score:            nil,
			ScoreVersion:     scoreVersion,
			Components:       emptyComponents,
			Confidence:       confidenceResult.Tier,
			ConfidenceMargin: confidenceResult.Margin,
			SampleCount:      len(filtered),
			EligibleCount:    len(eligible),
			DaysOfData:       daysOfData,
			Message:          msg,
			TrackedLLMCount:  len(trackedPlatforms),
			LLMsWithMention:  0,
		}
	}

	mentioned := make([]SampleInput, 0)
	for _, sample := range eligible {
		if sample.BrandMentioned {
			mentioned = append(mentioned, sample)
		}
	}

	positions := make([]float64, 0)
	for _, sample := range mentioned {
		if sample.Position != nil && *sample.Position > 0 {
			positions = append(positions, *sample.Position)
		}
	}

	llmsWithMention := make(map[string]struct{})
	for _, sample := range mentioned {
		if _, ok := trackedSet[sample.Platform]; ok {
			llmsWithMention[sample.Platform] = struct{}{}
		}
	}

	trackedLLMCount := len(trackedPlatforms)
	if options.Filters != nil && options.Filters.Platform != "" {
		trackedLLMCount = 1
	} else if options.Filters != nil && options.Filters.Topic != "" {
		platformsInTopic := make(map[string]struct{})
		for _, sample := range eligible {
			platformsInTopic[sample.Platform] = struct{}{}
		}
		if len(platformsInTopic) > 0 {
			trackedLLMCount = len(platformsInTopic)
		}
	}

	components := Components{
		MentionRate:     ComputeMentionRate(len(mentioned), len(eligible)),
		PositionQuality: ComputePositionQuality(positions),
		LLMCoverage:     ComputeLLMCoverage(len(llmsWithMention), trackedLLMCount),
	}
	score := ComputeVisibilityScore(components)

	return AggregateResult{
		Score:            &score,
		ScoreVersion:     scoreVersion,
		Components:       components,
		Confidence:       confidenceResult.Tier,
		ConfidenceMargin: confidenceResult.Margin,
		SampleCount:      len(filtered),
		EligibleCount:    len(eligible),
		DaysOfData:       daysOfData,
		Message:          confidenceResult.Message,
		TrackedLLMCount:  trackedLLMCount,
		LLMsWithMention:  len(llmsWithMention),
	}
}

func AggregateVisibilityForEntity(samples []SampleInput, entityName string, isBrand bool, options AggregateOptions) AggregateResult {
	if isBrand {
		return AggregateVisibility(samples, options)
	}

	adapted := make([]SampleInput, len(samples))
	for i, sample := range samples {
		mentioned := CompetitorMentionedInSample(sample, entityName)
		var position *float64
		if mentioned {
			idx := -1
			target := NormalizeName(entityName)
			for j, name := range sample.CompetitorNames {
				if NormalizeName(name) == target {
					idx = j
					break
				}
			}
			if idx >= 0 {
				p := float64(idx + 1)
				position = &p
			} else {
				p := 1.0
				position = &p
			}
		}
		adapted[i] = sample
		adapted[i].BrandMentioned = mentioned
		adapted[i].Position = position
	}
	options.Filters = nil
	return AggregateVisibility(adapted, options)
}

func AggregateByTopic(samples []SampleInput, topic string, options AggregateOptions) AggregateResult {
	filters := &AggregateFilters{Topic: topic}
	if options.Filters != nil {
		merged := *options.Filters
		merged.Topic = topic
		filters = &merged
	}
	options.Filters = filters
	return AggregateVisibility(samples, options)
}

func AggregateByPlatform(samples []SampleInput, platform string, options AggregateOptions) AggregateResult {
	filters := &AggregateFilters{Platform: platform}
	if options.Filters != nil {
		merged := *options.Filters
		merged.Platform = platform
		filters = &merged
	}
	options.Filters = filters
	return AggregateVisibility(samples, options)
}

func HasMatrixData(samples []SampleInput, minDays int) bool {
	for _, sample := range samples {
		if !sample.Indeterminate {
			return true
		}
	}
	return false
}

func HasMatrixDataLegacy(samples []SampleInput, minDays int) bool {
	eligible := make([]string, 0, len(samples))
	for _, sample := range samples {
		if !sample.Indeterminate {
			eligible = append(eligible, sample.SampledAt)
		}
	}
	return CountDistinctDays(eligible, time.Now().UTC()) >= minDays
}

func filterWindow(samples []SampleInput, windowDays int, now time.Time) []SampleInput {
	start := now.AddDate(0, 0, -windowDays)
	out := make([]SampleInput, 0, len(samples))
	for _, sample := range samples {
		t, err := time.Parse(time.RFC3339, sample.SampledAt)
		if err != nil {
			continue
		}
		if !t.Before(start) && !t.After(now) {
			out = append(out, sample)
		}
	}
	return out
}

func applyFilters(samples []SampleInput, filters *AggregateFilters) []SampleInput {
	if filters == nil {
		return samples
	}
	out := make([]SampleInput, 0, len(samples))
	for _, sample := range samples {
		if filters.Platform != "" && sample.Platform != filters.Platform {
			continue
		}
		if filters.Topic != "" && sample.Topic != filters.Topic {
			continue
		}
		if filters.Prompt != "" && sample.Prompt != filters.Prompt {
			continue
		}
		if filters.EntityName != "" {
			isBrand := filters.EntityIsBrand
			if isBrand {
				if !sample.BrandMentioned || sample.Indeterminate {
					continue
				}
			} else if !CompetitorMentionedInSample(sample, filters.EntityName) {
				continue
			}
		}
		out = append(out, sample)
	}
	return out
}

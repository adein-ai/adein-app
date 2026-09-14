package visibility

func sliceAggregateOptions(windowDays int, scoreVersion string, trackedPlatforms []string) AggregateOptions {
	return AggregateOptions{
		WindowDays:       windowDays,
		TrackedPlatforms: trackedPlatforms,
		ScoreVersion:     scoreVersion,
		AllowSliceScore:  true,
	}
}

func floatPtr(v float64) *float64 {
	return &v
}

func BuildVisibilityHeadline(samples []SampleInput, windowDays int, scoreVersion string) AggregateResult {
	if windowDays <= 0 {
		windowDays = 7
	}
	return AggregateVisibility(samples, AggregateOptions{
		WindowDays:       windowDays,
		TrackedPlatforms: TrackedPlatforms,
		ScoreVersion:     scoreVersion,
	})
}

func BuildRankingFromSamples(brandName string, samples []SampleInput, competitors []Competitor, windowDays int, scoreVersion string) []RankingRow {
	if windowDays <= 0 {
		windowDays = 7
	}
	opts := AggregateOptions{WindowDays: windowDays, TrackedPlatforms: TrackedPlatforms, ScoreVersion: scoreVersion}
	brandAggregate := AggregateVisibility(samples, opts)

	brandMentions := 0
	for _, sample := range samples {
		if sample.BrandMentioned && !sample.Indeterminate {
			brandMentions++
		}
	}

	brandRow := RankingRow{
		Rank:       1,
		Name:       brandName,
		Initials:   fallback(Initials(brandName), "ME"),
		Color:      "#138A7E",
		Mentions:   brandMentions,
		Visibility: brandAggregate.Score,
		IsYou:      true,
	}

	competitorRows := make([]RankingRow, 0, len(competitors))
	for _, item := range competitors {
		entityAggregate := AggregateVisibilityForEntity(samples, item.Name, false, opts)
		insufficient := IsCompetitorColdStart(samples, item.Name)
		var visibility *float64
		if !insufficient && entityAggregate.Score != nil {
			value := *entityAggregate.Score
			visibility = &value
		}
		competitorRows = append(competitorRows, RankingRow{
			Name:             NormalizeCompetitorName(item.Name),
			Initials:         fallback(Initials(item.Name), "CP"),
			Color:            "#79BBB2",
			Mentions:         item.Count,
			Visibility:       visibility,
			InsufficientData: insufficient,
		})
	}

	top := topCompetitors(competitorRows, 4)
	merged := append(top, brandRow)
	sortRanking(merged)
	for i := range merged {
		merged[i].Rank = i + 1
	}
	return merged
}

func BuildTopicsFromSamples(samples []SampleInput, windowDays int, scoreVersion string) []TopicRow {
	if windowDays <= 0 {
		windowDays = 7
	}
	topics := make(map[string]struct{})
	for _, sample := range samples {
		name := sample.Topic
		if name == "" {
			name = "General"
		}
		topics[name] = struct{}{}
	}

	out := make([]TopicRow, 0, len(topics))
	for name := range topics {
		aggregate := AggregateByTopic(samples, name, sliceAggregateOptions(windowDays, scoreVersion, TrackedPlatforms))
		promptSet := make(map[string]struct{})
		for _, sample := range samples {
			topic := sample.Topic
			if topic == "" {
				topic = "General"
			}
			if topic == name {
				promptSet[sample.Prompt] = struct{}{}
			}
		}
		var score *int
		needsAttention := false
		if aggregate.Score != nil {
			value := int(*aggregate.Score + 0.5)
			score = &value
			needsAttention = *aggregate.Score < 50
		}
		out = append(out, TopicRow{
			ID:             TopicID(name),
			Name:           name,
			Prompts:        len(promptSet),
			Score:          score,
			NeedsAttention: needsAttention,
		})
	}

	sortTopics(out)
	if len(out) > 5 {
		out = out[:5]
	}
	return out
}

func BuildMatrixValues(brandName string, samples []SampleInput, competitors []Competitor, windowDays int, scoreVersion string, activePlatforms []string) (brands []MatrixBrandRow, values [][]*int) {
	if windowDays <= 0 {
		windowDays = 7
	}
	if len(activePlatforms) == 0 {
		activePlatforms = []string{"chatgpt"}
	}
	entities := []struct {
		name  string
		isYou bool
		color string
	}{
		{brandName, true, "#138A7E"},
	}
	for i, competitor := range competitors {
		if i >= 4 {
			break
		}
		entities = append(entities, struct {
			name  string
			isYou bool
			color string
		}{NormalizeCompetitorName(competitor.Name), false, "#79BBB2"})
	}

	brands = make([]MatrixBrandRow, 0, len(entities))
	values = make([][]*int, 0, len(entities))
	sliceOpts := sliceAggregateOptions(windowDays, scoreVersion, activePlatforms)

	for _, entity := range entities {
		initials := Initials(entity.name)
		if initials == "" {
			if entity.isYou {
				initials = "ME"
			} else {
				initials = "CP"
			}
		}
		brands = append(brands, MatrixBrandRow{
			Name:     entity.name,
			Initials: initials,
			Color:    entity.color,
			IsYou:    entity.isYou,
		})

		row := make([]*int, len(activePlatforms))
		for i, platform := range activePlatforms {
			platformSamples := make([]SampleInput, 0)
			for _, sample := range samples {
				if sample.Platform == platform {
					platformSamples = append(platformSamples, sample)
				}
			}
			eligibleCount := 0
			for _, sample := range platformSamples {
				if !sample.Indeterminate {
					eligibleCount++
				}
			}
			if eligibleCount == 0 {
				row[i] = nil
				continue
			}

			var aggregate AggregateResult
			if entity.isYou {
				aggregate = AggregateByPlatform(samples, platform, sliceOpts)
			} else {
				aggregate = AggregateVisibilityForEntity(platformSamples, entity.name, false, sliceOpts)
			}
			if aggregate.Score == nil {
				row[i] = nil
				continue
			}
			row[i] = intPtr(int(*aggregate.Score + 0.5))
		}
		values = append(values, row)
	}
	return brands, values
}

func BuildPlatformScoresFromSamples(samples []SampleInput, previousScores map[string]*float64, windowDays int, scoreVersion string, activePlatforms []string) map[string]PlatformScore {
	if windowDays <= 0 {
		windowDays = 7
	}
	if len(activePlatforms) == 0 {
		activePlatforms = []string{"chatgpt"}
	}
	output := make(map[string]PlatformScore, len(activePlatforms))
	sliceOpts := sliceAggregateOptions(windowDays, scoreVersion, activePlatforms)

	for _, platform := range activePlatforms {
		platformSamples := make([]SampleInput, 0)
		for _, sample := range samples {
			if sample.Platform == platform && !sample.Indeterminate {
				platformSamples = append(platformSamples, sample)
			}
		}
		promptSet := make(map[string]struct{})
		for _, sample := range platformSamples {
			promptSet[sample.Prompt] = struct{}{}
		}

		if len(platformSamples) == 0 {
			output[platform] = PlatformScore{
				MentionRate: 0,
				PromptCount: 0,
				Delta:       0,
				HasData:     false,
			}
			continue
		}

		aggregate := AggregateByPlatform(samples, platform, sliceOpts)
		mentioned := make([]SampleInput, 0)
		for _, sample := range platformSamples {
			if sample.BrandMentioned {
				mentioned = append(mentioned, sample)
			}
		}
		var avgPosition *float64
		if len(mentioned) > 0 {
			total := 0.0
			count := 0
			for _, sample := range mentioned {
				if sample.Position != nil {
					total += *sample.Position
					count++
				}
			}
			if count > 0 {
				avg := total / float64(count)
				avgPosition = &avg
			}
		}

		score := 0.0
		if aggregate.Score != nil {
			score = *aggregate.Score
		}
		previous := score
		if stored := previousScores[platform]; stored != nil {
			previous = *stored
		}

		output[platform] = PlatformScore{
			Score:       floatPtr(score),
			MentionRate: aggregate.Components.MentionRate / 100,
			AvgPosition: avgPosition,
			PromptCount: len(promptSet),
			Delta:       round1(score - previous),
			HasData:     true,
		}
	}
	return output
}

func IsMatrixReady(samples []SampleInput) bool {
	return HasMatrixData(samples, MatrixMinDays)
}

func fallback(value, fallbackValue string) string {
	if value == "" {
		return fallbackValue
	}
	return value
}

func round1(v float64) float64 {
	return float64(int(v*10+0.5)) / 10
}

func topCompetitors(rows []RankingRow, limit int) []RankingRow {
	sorted := append([]RankingRow{}, rows...)
	sortRanking(sorted)
	if len(sorted) > limit {
		sorted = sorted[:limit]
	}
	return sorted
}

func sortRanking(rows []RankingRow) {
	for i := 0; i < len(rows); i++ {
		for j := i + 1; j < len(rows); j++ {
			if (rows[i].Visibility == nil && rows[j].Visibility != nil) ||
				(rows[i].Visibility != nil && rows[j].Visibility != nil && *rows[j].Visibility > *rows[i].Visibility) {
				rows[i], rows[j] = rows[j], rows[i]
			}
		}
	}
}

func sortTopics(rows []TopicRow) {
	for i := 0; i < len(rows); i++ {
		for j := i + 1; j < len(rows); j++ {
			if rows[j].Prompts > rows[i].Prompts ||
				(rows[j].Prompts == rows[i].Prompts && rows[i].Score == nil && rows[j].Score != nil) ||
				(rows[j].Prompts == rows[i].Prompts && rows[j].Score != nil && rows[i].Score != nil && *rows[j].Score > *rows[i].Score) {
				rows[i], rows[j] = rows[j], rows[i]
			}
		}
	}
}

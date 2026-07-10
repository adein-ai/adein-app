package visibility

import (
	"math"
	"time"
)

func CountDistinctDays(sampledAtValues []string, now time.Time) int {
	windowStart := now.UTC().AddDate(0, 0, -30)
	days := make(map[string]struct{})
	for _, iso := range sampledAtValues {
		t, err := time.Parse(time.RFC3339, iso)
		if err != nil {
			continue
		}
		if t.Before(windowStart) {
			continue
		}
		days[t.UTC().Format("2006-01-02")] = struct{}{}
	}
	return len(days)
}

func ComputeConfidence(daysOfData, sampleCount int) Confidence {
	if sampleCount == 0 {
		msg := "Collecting baseline..."
		return Confidence{Tier: ConfidenceLow, Margin: nil, Message: &msg}
	}
	if daysOfData <= ConfidenceLowMaxDays && sampleCount < 5 {
		msg := "Collecting baseline..."
		return Confidence{Tier: ConfidenceLow, Margin: nil, Message: &msg}
	}
	if daysOfData <= ConfidenceMediumMaxDays {
		margin := float64(ConfidenceMediumMargin)
		return Confidence{Tier: ConfidenceMedium, Margin: &margin, Message: nil}
	}
	margin := float64(ConfidenceHighMargin)
	return Confidence{Tier: ConfidenceHigh, Margin: &margin, Message: nil}
}

func FormatDeltaDisplay(delta float64) DeltaDisplay {
	abs := math.Abs(delta)
	if abs < DeltaDisplayThreshold {
		return DeltaDisplay{Value: nil, Label: "flat"}
	}
	value := math.Round(delta*10) / 10
	return DeltaDisplay{Value: &value, Label: ternary(delta >= 0, "up", "down")}
}

func ternary(cond bool, a, b string) string {
	if cond {
		return a
	}
	return b
}

func ConfidenceFromAggregate(result AggregateResult) Confidence {
	return Confidence{
		Tier:    result.Confidence,
		Margin:  result.ConfidenceMargin,
		Message: result.Message,
	}
}

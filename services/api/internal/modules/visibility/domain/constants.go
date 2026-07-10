package visibility

const (
	ScoreVersion = "v2_visibility"

	WeightMention     = 0.5
	WeightPosition    = 0.3
	WeightLLMCoverage = 0.2

	ConfidenceLowMaxDays     = 2
	ConfidenceMediumMaxDays  = 6
	ConfidenceMediumMargin   = 6
	ConfidenceHighMargin     = 3
	DeltaDisplayThreshold    = 5
	MatrixMinDays            = 5
	CompetitorColdStartDays  = 3
	IndeterminateMinLength   = 50
)

var TrackedPlatforms = []string{
	"chatgpt",
	"perplexity",
	"gemini",
	"claude",
	"copilot",
}

var PlatformLabels = map[string]string{
	"chatgpt":    "ChatGPT",
	"perplexity": "Perplexity",
	"gemini":     "Gemini",
	"claude":     "Claude",
	"copilot":    "Copilot",
}

var PlatformOrder = []string{"chatgpt", "claude", "perplexity", "gemini", "copilot"}

var PlatformChip = map[string]string{
	"chatgpt":    "GPT",
	"perplexity": "PRPLX",
	"gemini":     "GEM",
	"claude":     "CLD",
	"copilot":    "CPLT",
}

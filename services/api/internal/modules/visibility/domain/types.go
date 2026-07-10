package visibility

type ConfidenceTier string

const (
	ConfidenceLow    ConfidenceTier = "low"
	ConfidenceMedium ConfidenceTier = "medium"
	ConfidenceHigh   ConfidenceTier = "high"
)

type SampleInput struct {
	Platform        string
	Topic           string
	Prompt          string
	BrandMentioned  bool
	Position        *float64
	Indeterminate   bool
	SampledAt       string
	CitedURLs       []string
	CompetitorNames []string
}

type Components struct {
	MentionRate     float64 `json:"mentionRate"`
	PositionQuality float64 `json:"positionQuality"`
	LLMCoverage     float64 `json:"llmCoverage"`
}

type AggregateResult struct {
	Score             *float64       `json:"score"`
	ScoreVersion      string         `json:"scoreVersion"`
	Components        Components     `json:"components"`
	Confidence        ConfidenceTier `json:"confidence"`
	ConfidenceMargin  *float64       `json:"confidenceMargin"`
	SampleCount       int            `json:"sampleCount"`
	EligibleCount     int            `json:"eligibleCount"`
	DaysOfData        int            `json:"daysOfData"`
	Message           *string        `json:"message"`
	TrackedLLMCount   int            `json:"trackedLlmCount"`
	LLMsWithMention   int            `json:"llmsWithMention"`
}

type AggregateFilters struct {
	Platform      string
	Topic         string
	Prompt        string
	EntityName    string
	EntityIsBrand bool
}

type AggregateOptions struct {
	WindowDays       int
	TrackedPlatforms []string
	Filters          *AggregateFilters
	ScoreVersion     string
	// AllowSliceScore computes a score from any eligible samples (platform/topic/matrix views)
	AllowSliceScore bool
}

type Confidence struct {
	Tier    ConfidenceTier `json:"tier"`
	Margin  *float64       `json:"margin"`
	Message *string        `json:"message"`
}

type DeltaDisplay struct {
	Value *float64 `json:"value"`
	Label string   `json:"label"`
}

type TrendPoint struct {
	Date  string  `json:"date"`
	Label string  `json:"label"`
	Score float64 `json:"score"`
}

type RankingRow struct {
	Rank             int     `json:"rank"`
	Name             string  `json:"name"`
	Initials         string  `json:"initials"`
	Color            string  `json:"color"`
	Mentions         int     `json:"mentions"`
	Position         float64 `json:"position"`
	Change           float64 `json:"change"`
	Visibility       float64 `json:"visibility"`
	IsYou            bool    `json:"isYou,omitempty"`
	InsufficientData bool    `json:"insufficientData,omitempty"`
}

type TopicRow struct {
	ID             string  `json:"id"`
	Name           string  `json:"name"`
	Prompts        int     `json:"prompts"`
	Score          int     `json:"score"`
	NeedsAttention bool    `json:"needsAttention"`
}

type CitationRow struct {
	ID        string   `json:"id"`
	Domain    string   `json:"domain"`
	Path      string   `json:"path"`
	URL       string   `json:"url"`
	Owned     bool     `json:"owned"`
	Platforms []string `json:"platforms"`
	Count     int      `json:"count"`
}

type PromptAnalysisRow struct {
	ID            string   `json:"id"`
	Platform      string   `json:"platform"`
	Prompt        string   `json:"prompt"`
	Topic         string   `json:"topic"`
	Score         int      `json:"score"`
	Mentioned     bool     `json:"mentioned"`
	Position      *float64 `json:"position"`
	Sentiment     string   `json:"sentiment"`
	AnswerSummary string   `json:"answerSummary"`
	Evidence      string   `json:"evidence"`
	Competitors   []string `json:"competitors"`
}

type PlatformScore struct {
	Score       *float64 `json:"score"`
	MentionRate float64  `json:"mentionRate"`
	AvgPosition *float64 `json:"avgPosition"`
	PromptCount int      `json:"promptCount"`
	Delta       float64  `json:"delta"`
	HasData     bool     `json:"hasData"`
}

type MatrixBrandRow struct {
	Name     string `json:"name"`
	Initials string `json:"initials"`
	Color    string `json:"color"`
	IsYou    bool   `json:"isYou,omitempty"`
}

type RadarAxis struct {
	Key         string `json:"key"`
	Label       string `json:"label"`
	Description string `json:"description"`
}

type RadarSeries struct {
	Name     string    `json:"name"`
	Initials string    `json:"initials"`
	Color    string    `json:"color"`
	IsYou    bool      `json:"isYou,omitempty"`
	Values   []*int    `json:"values"`
}

type Radar struct {
	Axes   []RadarAxis   `json:"axes"`
	Series []RadarSeries `json:"series"`
}

type DashboardPayload struct {
	WorkspaceSlug   string                    `json:"workspaceSlug"`
	BrandName       string                    `json:"brandName"`
	Score           float64                   `json:"score"`
	ScoreDisplay    *float64                  `json:"scoreDisplay"`
	Confidence      Confidence                `json:"confidence"`
	ScoreVersion    string                    `json:"scoreVersion"`
	Delta           float64                   `json:"delta"`
	DeltaDisplay    DeltaDisplay              `json:"deltaDisplay"`
	Trend           []TrendPoint              `json:"trend"`
	MatrixReady     bool                      `json:"matrixReady"`
	Ranking         []RankingRow              `json:"ranking"`
	Matrix          MatrixPayload             `json:"matrix"`
	Topics          []TopicRow                `json:"topics"`
	Citations       []CitationRow             `json:"citations"`
	PromptAnalysis  []PromptAnalysisRow       `json:"promptAnalysis"`
	Radar           Radar                     `json:"radar"`
	ActivePlatforms []string                  `json:"activePlatforms"`
	PlatformScores  map[string]PlatformScore  `json:"platformScores"`
	LastScanAt      *string                   `json:"lastScanAt"`
	ScanCount       int                       `json:"scanCount"`
}

type MatrixPayload struct {
	Platforms []string         `json:"platforms"`
	Brands    []MatrixBrandRow `json:"brands"`
	Values    [][]*int         `json:"values"`
}

type Competitor struct {
	Name  string
	Count int
}

type PromptResultRow struct {
	ID            string
	Platform      string
	Prompt        string
	Topic         string
	Mentioned     bool
	Position      *float64
	Sentiment     string
	AnswerSummary string
	Evidence      string
	Competitors   []string
}

type CitationDBRow struct {
	ID            string
	Domain        string
	URLPath       string
	Platform      string
	CitationCount int
	IsOwned       bool
}

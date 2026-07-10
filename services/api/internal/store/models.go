package store

type ScanRow struct {
	ID          string
	BrandName   string
	Score       float64
	AvgPosition *float64
	Breakdown   map[string]any
	CompletedAt string
	CreatedAt   string
	Competitors []Competitor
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

type SnapshotRow struct {
	SnapshotDate string
	Score        float64
	ScoreVersion string
}

type PlatformScoreRow struct {
	Platform        string
	VisibilityScore float64
	MentionRate     float64
	AvgPosition     *float64
	PromptCount     int
}

type CitationDBRow struct {
	ID            string
	Domain        string
	URLPath       string
	Platform      string
	CitationCount int
	IsOwned       bool
}

type SampleRow struct {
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

package store

type ScanRow struct {
	ID        string
	BrandName string
	Score     float64
	// MentionRate is the stored visibility (0..1). Score holds the retired 0.5/0.3/0.2 composite
	// on older rows, so visibility reads MentionRate, never Score.
	MentionRate *float64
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
	MentionRate  *float64
	ScoreVersion string
}

type PlatformScoreRow struct {
	Platform        string
	VisibilityScore float64
	MentionRate     *float64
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

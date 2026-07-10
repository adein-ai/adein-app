package llm

type DiscoveryPrompt struct {
	Prompt string
	Topic  string
}

type PromptResult struct {
	Prompt        string
	Topic         string
	Mentioned     bool
	Position      *float64
	Sentiment     string
	Competitors   []string
	CitedURLs     []string
	AnswerSummary string
	Evidence      string
}

type PlatformScanResult struct {
	Platform        string
	Model           string
	PromptCount     int
	Score           float64
	MentionRate     float64
	AvgPosition     *float64
	Sentiment       string
	TopCompetitors  []CompetitorCount
	MissingTopics   []string
	WhyThisScore    []string
	PromptResults   []PromptResult
}

type CompetitorCount struct {
	Name  string
	Count int
}

type ScanResult struct {
	BrandName       string
	Category        string
	Model           string
	PromptCount     int
	Score           float64
	MentionRate     float64
	AvgPosition     *float64
	Sentiment       string
	TopCompetitors  []CompetitorCount
	MissingTopics   []string
	WhyThisScore    []string
	PromptResults   []PromptResult
	PlatformResults []PlatformScanResult
	Disclaimer      string
}

type ScoreBreakdown struct {
	MentionRate     float64
	MentionPoints   int
	AvgPosition     *float64
	PositionPoints  int
	PositionQuality float64
	SentimentLabel  string
	SentimentPoints int
	CoveragePoints  int
	LLMCoverage     float64
	TotalScore      float64
	ScoreVersion    string
}

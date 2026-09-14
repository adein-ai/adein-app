package store

import (
	"context"
	"fmt"
	"net/url"
	"strings"
	"time"
)

type Workspace struct {
	ID   string
	Slug string
}

func (c *Client) GetWorkspaceBySlug(ctx context.Context, slug string) (*Workspace, error) {
	q := url.Values{}
	q.Set("select", "id,slug")
	q.Set("slug", "eq."+strings.ToLower(strings.TrimSpace(slug)))
	q.Set("limit", "1")

	var rows []struct {
		ID   string `json:"id"`
		Slug string `json:"slug"`
	}
	if err := c.selectRows(ctx, "workspaces", q, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, nil
	}
	return &Workspace{ID: rows[0].ID, Slug: rows[0].Slug}, nil
}

func (c *Client) IsWorkspaceMember(ctx context.Context, workspaceID, userID string) (bool, error) {
	q := url.Values{}
	q.Set("select", "workspace_id")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("user_id", "eq."+userID)
	q.Set("limit", "1")

	var rows []struct {
		WorkspaceID string `json:"workspace_id"`
	}
	if err := c.selectRows(ctx, "workspace_members", q, &rows); err != nil {
		return false, err
	}
	return len(rows) > 0, nil
}

func (c *Client) GetLatestScan(ctx context.Context, workspaceID, scoreVersion string) (*ScanRow, error) {
	q := url.Values{}
	q.Set("select", "id,brand_name,score,mention_rate,avg_position,breakdown,completed_at,created_at,top_competitors")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("status", "eq.completed")
	q.Set("order", "created_at.desc")
	q.Set("limit", "1")
	q.Set("score_version", "eq."+scoreVersion)

	var rows []scanDBRow
	if err := c.selectRows(ctx, "scans", q, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, nil
	}
	return rows[0].toModel(), nil
}

func (c *Client) GetPreviousScans(ctx context.Context, workspaceID, scoreVersion string, limit int) ([]ScanRow, error) {
	q := url.Values{}
	q.Set("select", "id,brand_name,score,mention_rate,avg_position,breakdown,completed_at,created_at,top_competitors")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("status", "eq.completed")
	q.Set("score_version", "eq."+scoreVersion)
	q.Set("order", "created_at.desc")
	q.Set("limit", fmt.Sprintf("%d", limit))

	var rows []scanDBRow
	if err := c.selectRows(ctx, "scans", q, &rows); err != nil {
		return nil, err
	}
	out := make([]ScanRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, *row.toModel())
	}
	return out, nil
}

func (c *Client) GetSnapshots(ctx context.Context, workspaceID, scoreVersion string, limit int) ([]SnapshotRow, error) {
	q := url.Values{}
	q.Set("select", "snapshot_date,score,mention_rate,score_version")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("platform", "eq.all")
	q.Set("score_version", "eq."+scoreVersion)
	q.Set("order", "snapshot_date.asc")
	q.Set("limit", fmt.Sprintf("%d", limit))

	var rows []struct {
		SnapshotDate string   `json:"snapshot_date"`
		Score        float64  `json:"score"`
		MentionRate  *float64 `json:"mention_rate"`
		ScoreVersion string   `json:"score_version"`
	}
	if err := c.selectRows(ctx, "daily_visibility_snapshots", q, &rows); err != nil {
		return nil, err
	}
	out := make([]SnapshotRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, SnapshotRow{
			SnapshotDate: row.SnapshotDate,
			Score:        row.Score,
			MentionRate:  row.MentionRate,
			ScoreVersion: row.ScoreVersion,
		})
	}
	return out, nil
}

func (c *Client) GetPromptResults(ctx context.Context, scanID string) ([]PromptResultRow, error) {
	q := url.Values{}
	q.Set("select", "id,platform,prompt,topic,mentioned,position,sentiment,competitors,answer_summary,evidence")
	q.Set("scan_id", "eq."+scanID)
	q.Set("order", "created_at.asc")

	var rows []promptDBRow
	if err := c.selectRows(ctx, "scan_prompt_results", q, &rows); err != nil {
		return nil, err
	}
	out := make([]PromptResultRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.toModel())
	}
	return out, nil
}

func (c *Client) GetCitations(ctx context.Context, scanID string, limit int) ([]CitationDBRow, error) {
	q := url.Values{}
	q.Set("select", "id,domain,url_path,platform,citation_count,is_owned")
	q.Set("scan_id", "eq."+scanID)
	q.Set("order", "created_at.desc")
	q.Set("limit", fmt.Sprintf("%d", limit))

	var rows []citationDBRow
	if err := c.selectRows(ctx, "scan_citations", q, &rows); err != nil {
		return nil, err
	}
	out := make([]CitationDBRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.toModel())
	}
	return out, nil
}

func (c *Client) GetPlatformScores(ctx context.Context, scanID string) ([]PlatformScoreRow, error) {
	q := url.Values{}
	q.Set("select", "platform,visibility_score,mention_rate,avg_position,prompt_count")
	q.Set("scan_id", "eq."+scanID)

	var rows []platformScoreDBRow
	if err := c.selectRows(ctx, "scan_platform_scores", q, &rows); err != nil {
		return nil, err
	}
	out := make([]PlatformScoreRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.toModel())
	}
	return out, nil
}

func (c *Client) CountCompletedScans(ctx context.Context, workspaceID string) (int, error) {
	q := url.Values{}
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("status", "eq.completed")
	return c.countRows(ctx, "scans", q)
}

func (c *Client) LoadVisibilitySamples(ctx context.Context, workspaceID, scoreVersion string, windowDays int) ([]SampleRow, error) {
	since := time.Now().UTC().AddDate(0, 0, -windowDays).Format(time.RFC3339)
	q := url.Values{}
	q.Set("select", "platform,topic,prompt_text,brand_mentioned,position,indeterminate,sampled_at,cited_urls,competitor_names,score_version")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("sampled_at", "gte."+since)
	q.Set("order", "sampled_at.asc")
	if scoreVersion != "" {
		q.Set("score_version", "eq."+scoreVersion)
	}

	var rows []sampleDBRow
	if err := c.selectRows(ctx, "visibility_samples", q, &rows); err != nil {
		return nil, err
	}
	out := make([]SampleRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.toModel())
	}
	return out, nil
}

type scanDBRow struct {
	ID             string          `json:"id"`
	BrandName      string          `json:"brand_name"`
	Score          float64         `json:"score"`
	MentionRate    *float64        `json:"mention_rate"`
	AvgPosition    *float64        `json:"avg_position"`
	Breakdown      jsonMap         `json:"breakdown"`
	CompletedAt    *string         `json:"completed_at"`
	CreatedAt      string          `json:"created_at"`
	TopCompetitors jsonCompetitors `json:"top_competitors"`
}

type jsonMap map[string]any

type jsonCompetitors []struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

func (r scanDBRow) toModel() *ScanRow {
	competitors := make([]Competitor, 0, len(r.TopCompetitors))
	for _, item := range r.TopCompetitors {
		competitors = append(competitors, Competitor{Name: item.Name, Count: item.Count})
	}
	completedAt := r.CreatedAt
	if r.CompletedAt != nil && *r.CompletedAt != "" {
		completedAt = *r.CompletedAt
	}
	return &ScanRow{
		ID:          r.ID,
		BrandName:   r.BrandName,
		Score:       r.Score,
		MentionRate: r.MentionRate,
		AvgPosition: r.AvgPosition,
		Breakdown:   r.Breakdown,
		CompletedAt: completedAt,
		CreatedAt:   r.CreatedAt,
		Competitors: competitors,
	}
}

type promptDBRow struct {
	ID            string          `json:"id"`
	Platform      *string         `json:"platform"`
	Prompt        string          `json:"prompt"`
	Topic         string          `json:"topic"`
	Mentioned     bool            `json:"mentioned"`
	Position      *float64        `json:"position"`
	Sentiment     string          `json:"sentiment"`
	Competitors   jsonStringSlice `json:"competitors"`
	AnswerSummary string          `json:"answer_summary"`
	Evidence      string          `json:"evidence"`
}

type jsonStringSlice []string

func (r promptDBRow) toModel() PromptResultRow {
	platform := "chatgpt"
	if r.Platform != nil && *r.Platform != "" {
		platform = *r.Platform
	}
	return PromptResultRow{
		ID:            r.ID,
		Platform:      platform,
		Prompt:        r.Prompt,
		Topic:         r.Topic,
		Mentioned:     r.Mentioned,
		Position:      r.Position,
		Sentiment:     r.Sentiment,
		AnswerSummary: r.AnswerSummary,
		Evidence:      r.Evidence,
		Competitors:   []string(r.Competitors),
	}
}

type citationDBRow struct {
	ID            string `json:"id"`
	Domain        string `json:"domain"`
	URLPath       string `json:"url_path"`
	Platform      string `json:"platform"`
	CitationCount int    `json:"citation_count"`
	IsOwned       bool   `json:"is_owned"`
}

func (r citationDBRow) toModel() CitationDBRow {
	return CitationDBRow{
		ID:            r.ID,
		Domain:        r.Domain,
		URLPath:       r.URLPath,
		Platform:      r.Platform,
		CitationCount: r.CitationCount,
		IsOwned:       r.IsOwned,
	}
}

type platformScoreDBRow struct {
	Platform        string   `json:"platform"`
	VisibilityScore float64  `json:"visibility_score"`
	MentionRate     *float64 `json:"mention_rate"`
	AvgPosition     *float64 `json:"avg_position"`
	PromptCount     int      `json:"prompt_count"`
}

func (r platformScoreDBRow) toModel() PlatformScoreRow {
	return PlatformScoreRow{
		Platform:        r.Platform,
		VisibilityScore: r.VisibilityScore,
		MentionRate:     r.MentionRate,
		AvgPosition:     r.AvgPosition,
		PromptCount:     r.PromptCount,
	}
}

type sampleDBRow struct {
	Platform        string          `json:"platform"`
	Topic           string          `json:"topic"`
	PromptText      string          `json:"prompt_text"`
	BrandMentioned  bool            `json:"brand_mentioned"`
	Position        *float64        `json:"position"`
	Indeterminate   bool            `json:"indeterminate"`
	SampledAt       string          `json:"sampled_at"`
	CitedURLs       jsonStringSlice `json:"cited_urls"`
	CompetitorNames jsonStringSlice `json:"competitor_names"`
}

func (r sampleDBRow) toModel() SampleRow {
	topic := r.Topic
	if topic == "" {
		topic = "General"
	}
	return SampleRow{
		Platform:        r.Platform,
		Topic:           topic,
		Prompt:          r.PromptText,
		BrandMentioned:  r.BrandMentioned,
		Position:        r.Position,
		Indeterminate:   r.Indeterminate,
		SampledAt:       r.SampledAt,
		CitedURLs:       []string(r.CitedURLs),
		CompetitorNames: []string(r.CompetitorNames),
	}
}

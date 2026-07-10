package store

import (
	"context"
	"fmt"
	"net/url"
	"strings"
	"time"
)

type PrimaryWorkspace struct {
	WorkspaceID         string
	WorkspaceSlug       string
	OnboardingCompleted bool
}

type KBPromptRow struct {
	ID         string
	PromptText string
	CreatedAt  string
}

type OnboardingSocial struct {
	Platform   string
	ProfileURL string
}

type OnboardingCompetitor struct {
	CompanyName string
	WebsiteURL  string
}

type OnboardingInput struct {
	WorkspaceName   string
	BrandName       string
	WebsiteURL      string
	PrimaryIndustry string
	SubdomainURL    string
	Socials         []OnboardingSocial
	Competitors     []OnboardingCompetitor
	Prompts         []string
}

func (c *Client) GetUserPrimaryWorkspace(ctx context.Context, userID string) (*PrimaryWorkspace, error) {
	q := url.Values{}
	q.Set("select", "workspace_id,workspaces(id,slug)")
	q.Set("user_id", "eq."+userID)
	q.Set("order", "created_at.asc")
	q.Set("limit", "1")

	var rows []struct {
		WorkspaceID string `json:"workspace_id"`
		Workspaces  any    `json:"workspaces"`
	}
	if err := c.selectRows(ctx, "workspace_members", q, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, nil
	}

	workspaceID, slug := parseEmbeddedWorkspace(rows[0].Workspaces)
	if workspaceID == "" || slug == "" {
		return nil, nil
	}

	onboardingCompleted, err := c.hasCompletedOnboarding(ctx, workspaceID)
	if err != nil {
		return nil, err
	}

	return &PrimaryWorkspace{
		WorkspaceID:         workspaceID,
		WorkspaceSlug:       slug,
		OnboardingCompleted: onboardingCompleted,
	}, nil
}

func (c *Client) GetOwnedWorkspace(ctx context.Context, userID string) (*Workspace, error) {
	q := url.Values{}
	q.Set("select", "workspace_id,workspaces(id,slug,name)")
	q.Set("user_id", "eq."+userID)
	q.Set("role", "eq.owner")
	q.Set("order", "created_at.asc")
	q.Set("limit", "1")

	var rows []struct {
		WorkspaceID string `json:"workspace_id"`
		Workspaces  any    `json:"workspaces"`
	}
	if err := c.selectRows(ctx, "workspace_members", q, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, nil
	}

	id, slug := parseEmbeddedWorkspace(rows[0].Workspaces)
	if id == "" {
		return nil, nil
	}
	return &Workspace{ID: id, Slug: slug}, nil
}

func parseEmbeddedWorkspace(raw any) (id, slug string) {
	switch v := raw.(type) {
	case map[string]any:
		id = stringValue(v["id"])
		slug = stringValue(v["slug"])
	case []any:
		if len(v) > 0 {
			if row, ok := v[0].(map[string]any); ok {
				id = stringValue(row["id"])
				slug = stringValue(row["slug"])
			}
		}
	}
	return id, slug
}

func stringValue(v any) string {
	if s, ok := v.(string); ok {
		return s
	}
	return ""
}

func (c *Client) hasCompletedOnboarding(ctx context.Context, workspaceID string) (bool, error) {
	q := url.Values{}
	q.Set("select", "completed_at")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("limit", "1")

	var rows []struct {
		CompletedAt *string `json:"completed_at"`
	}
	if err := c.selectRows(ctx, "onboarding_states", q, &rows); err != nil {
		return false, err
	}
	if len(rows) == 0 {
		return false, nil
	}
	return rows[0].CompletedAt != nil && strings.TrimSpace(*rows[0].CompletedAt) != "", nil
}

func (c *Client) UpdateWorkspace(ctx context.Context, workspaceID, name string) (*Workspace, error) {
	q := url.Values{}
	q.Set("id", "eq."+workspaceID)

	var rows []struct {
		ID   string `json:"id"`
		Slug string `json:"slug"`
	}
	if err := c.patchRows(ctx, "workspaces", q, map[string]any{
		"name":   name,
		"status": "active",
	}, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, fmt.Errorf("failed to update workspace")
	}
	return &Workspace{ID: rows[0].ID, Slug: rows[0].Slug}, nil
}

func (c *Client) InsertWorkspace(ctx context.Context, name, slug string) (*Workspace, error) {
	var rows []struct {
		ID   string `json:"id"`
		Slug string `json:"slug"`
	}
	if err := c.insertRows(ctx, "workspaces", map[string]any{
		"name":   name,
		"slug":   slug,
		"status": "active",
	}, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, fmt.Errorf("failed to save workspace")
	}
	return &Workspace{ID: rows[0].ID, Slug: rows[0].Slug}, nil
}

func (c *Client) UpsertWorkspaceMember(ctx context.Context, workspaceID, userID, role string) error {
	return c.upsertRows(ctx, "workspace_members", "workspace_id,user_id", map[string]any{
		"workspace_id": workspaceID,
		"user_id":      userID,
		"role":         role,
	}, nil)
}

func (c *Client) UpsertBrandProfile(ctx context.Context, workspaceID string, input OnboardingInput) error {
	subdomain := strings.TrimSpace(input.SubdomainURL)
	var subdomainPtr any
	if subdomain != "" {
		subdomainPtr = subdomain
	}
	return c.upsertRows(ctx, "brand_profiles", "workspace_id", map[string]any{
		"workspace_id":     workspaceID,
		"brand_name":       input.BrandName,
		"website_url":      input.WebsiteURL,
		"primary_industry": input.PrimaryIndustry,
		"subdomain_url":    subdomainPtr,
		"metadata":         map[string]any{},
	}, nil)
}

func (c *Client) ReplaceSocialProfiles(ctx context.Context, workspaceID string, socials []OnboardingSocial) error {
	q := url.Values{}
	q.Set("workspace_id", "eq."+workspaceID)
	if err := c.deleteRows(ctx, "social_profiles", q); err != nil {
		return err
	}
	if len(socials) == 0 {
		return nil
	}
	payload := make([]map[string]any, 0, len(socials))
	for _, item := range socials {
		payload = append(payload, map[string]any{
			"workspace_id": workspaceID,
			"platform":     item.Platform,
			"profile_url":  item.ProfileURL,
		})
	}
	return c.insertRows(ctx, "social_profiles", payload, nil)
}

func (c *Client) ReplaceCompetitors(ctx context.Context, workspaceID string, competitors []OnboardingCompetitor) error {
	q := url.Values{}
	q.Set("workspace_id", "eq."+workspaceID)
	if err := c.deleteRows(ctx, "competitors", q); err != nil {
		return err
	}
	if len(competitors) == 0 {
		return nil
	}
	payload := make([]map[string]any, 0, len(competitors))
	for _, item := range competitors {
		payload = append(payload, map[string]any{
			"workspace_id":  workspaceID,
			"company_name":  item.CompanyName,
			"website_url":   item.WebsiteURL,
		})
	}
	return c.insertRows(ctx, "competitors", payload, nil)
}

func (c *Client) ClearWorkspaceKnowledgeBase(ctx context.Context, workspaceID string) error {
	q := url.Values{}
	q.Set("workspace_id", "eq."+workspaceID)
	if err := c.deleteRows(ctx, "kb_prompts", q); err != nil {
		return err
	}
	return c.deleteRows(ctx, "kb_nodes", q)
}

func (c *Client) InsertKBNode(ctx context.Context, workspaceID, name string) (string, error) {
	var rows []struct {
		ID string `json:"id"`
	}
	if err := c.insertRows(ctx, "kb_nodes", map[string]any{
		"workspace_id": workspaceID,
		"node_type":    "category",
		"name":         name,
		"description":  "Primary onboarding category",
		"sort_order":   0,
		"metadata":     map[string]any{},
	}, &rows); err != nil {
		return "", err
	}
	if len(rows) == 0 {
		return "", fmt.Errorf("failed to save knowledge base")
	}
	return rows[0].ID, nil
}

func (c *Client) InsertKBPrompts(ctx context.Context, workspaceID, kbNodeID string, prompts []string) error {
	if len(prompts) == 0 {
		return nil
	}
	payload := make([]map[string]any, 0, len(prompts))
	for _, text := range prompts {
		payload = append(payload, map[string]any{
			"workspace_id": workspaceID,
			"kb_node_id":   kbNodeID,
			"prompt_text":  text,
			"source":       "manual",
		})
	}
	return c.insertRows(ctx, "kb_prompts", payload, nil)
}

func (c *Client) UpsertOnboardingState(ctx context.Context, workspaceID string, socialCount, competitorCount, promptCount int) error {
	return c.upsertRows(ctx, "onboarding_states", "workspace_id", map[string]any{
		"workspace_id": workspaceID,
		"current_step": 6,
		"completed_at": time.Now().UTC().Format(time.RFC3339),
		"payload": map[string]any{
			"has_socials":       socialCount > 0,
			"competitor_count":  competitorCount,
			"prompt_count":      promptCount,
		},
	}, nil)
}

func (c *Client) ListKBPrompts(ctx context.Context, workspaceID string) ([]KBPromptRow, error) {
	q := url.Values{}
	q.Set("select", "id,prompt_text,created_at")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("order", "created_at.asc")

	var rows []struct {
		ID         string `json:"id"`
		PromptText string `json:"prompt_text"`
		CreatedAt  string `json:"created_at"`
	}
	if err := c.selectRows(ctx, "kb_prompts", q, &rows); err != nil {
		return nil, err
	}
	out := make([]KBPromptRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, KBPromptRow{
			ID:         row.ID,
			PromptText: row.PromptText,
			CreatedAt:  row.CreatedAt,
		})
	}
	return out, nil
}

func (c *Client) CountKBPrompts(ctx context.Context, workspaceID string) (int, error) {
	q := url.Values{}
	q.Set("workspace_id", "eq."+workspaceID)
	return c.countRows(ctx, "kb_prompts", q)
}

func (c *Client) HasKBPromptText(ctx context.Context, workspaceID, promptText string) (bool, error) {
	q := url.Values{}
	q.Set("select", "id")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("prompt_text", "ilike."+promptText)
	q.Set("limit", "1")

	var rows []struct {
		ID string `json:"id"`
	}
	if err := c.selectRows(ctx, "kb_prompts", q, &rows); err != nil {
		return false, err
	}
	return len(rows) > 0, nil
}

func (c *Client) GetPrimaryKBNodeID(ctx context.Context, workspaceID string) (string, error) {
	q := url.Values{}
	q.Set("select", "id")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("order", "sort_order.asc,created_at.asc")
	q.Set("limit", "1")

	var rows []struct {
		ID string `json:"id"`
	}
	if err := c.selectRows(ctx, "kb_nodes", q, &rows); err != nil {
		return "", err
	}
	if len(rows) > 0 && rows[0].ID != "" {
		return rows[0].ID, nil
	}

	industry := "General"
	bq := url.Values{}
	bq.Set("select", "primary_industry")
	bq.Set("workspace_id", "eq."+workspaceID)
	bq.Set("limit", "1")
	var brandRows []struct {
		PrimaryIndustry string `json:"primary_industry"`
	}
	if err := c.selectRows(ctx, "brand_profiles", bq, &brandRows); err == nil && len(brandRows) > 0 {
		if v := strings.TrimSpace(brandRows[0].PrimaryIndustry); v != "" {
			industry = v
		}
	}

	return c.InsertKBNode(ctx, workspaceID, industry)
}

func (c *Client) InsertKBPrompt(ctx context.Context, workspaceID, kbNodeID, promptText string) (*KBPromptRow, error) {
	var rows []struct {
		ID         string `json:"id"`
		PromptText string `json:"prompt_text"`
		CreatedAt  string `json:"created_at"`
	}
	if err := c.insertRows(ctx, "kb_prompts", map[string]any{
		"workspace_id": workspaceID,
		"kb_node_id":   kbNodeID,
		"prompt_text":  promptText,
		"source":       "manual",
	}, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, fmt.Errorf("failed to save prompt")
	}
	return &KBPromptRow{
		ID:         rows[0].ID,
		PromptText: rows[0].PromptText,
		CreatedAt:  rows[0].CreatedAt,
	}, nil
}

func (c *Client) DeleteKBPrompt(ctx context.Context, workspaceID, promptID string) error {
	q := url.Values{}
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("id", "eq."+promptID)
	return c.deleteRows(ctx, "kb_prompts", q)
}

func slugify(input string) string {
	normalized := strings.ToLower(strings.TrimSpace(input))
	var b strings.Builder
	lastDash := false
	for _, r := range normalized {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			lastDash = false
			continue
		}
		if !lastDash && b.Len() > 0 {
			b.WriteByte('-')
			lastDash = true
		}
	}
	out := strings.Trim(b.String(), "-")
	if out == "" {
		return "workspace"
	}
	return out
}

func isUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	return strings.Contains(err.Error(), "23505") || strings.Contains(strings.ToLower(err.Error()), "duplicate")
}

func (c *Client) ResolveWorkspaceForUser(ctx context.Context, userID, workspaceName string) (*Workspace, error) {
	if owned, err := c.GetOwnedWorkspace(ctx, userID); err != nil {
		return nil, err
	} else if owned != nil {
		return c.UpdateWorkspace(ctx, owned.ID, workspaceName)
	}

	baseSlug := slugify(workspaceName)
	for attempt := 0; attempt < 20; attempt++ {
		slug := baseSlug
		if attempt > 0 {
			slug = fmt.Sprintf("%s-%d", baseSlug, attempt+1)
		}
		workspace, err := c.InsertWorkspace(ctx, workspaceName, slug)
		if err == nil {
			return workspace, nil
		}
		if !isUniqueViolation(err) {
			return nil, err
		}
	}
	return nil, fmt.Errorf("could not allocate a unique workspace slug")
}

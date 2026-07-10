package store

import (
	"context"
	"net/url"
	"strings"
)

type WorkspaceScanContext struct {
	WorkspaceID   string
	WorkspaceSlug string
	BrandName     string
	WebsiteURL    string
	Industry      string
	PromptTexts   []string
}

type PromptMeta struct {
	PromptText string
	CreatedAt  string
}

func (c *Client) ListActiveWorkspaceIDs(ctx context.Context) ([]string, error) {
	q := url.Values{}
	q.Set("select", "id")
	q.Set("status", "eq.active")

	var rows []struct {
		ID string `json:"id"`
	}
	if err := c.selectRows(ctx, "workspaces", q, &rows); err != nil {
		return nil, err
	}
	out := make([]string, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.ID)
	}
	return out, nil
}

func (c *Client) GetWorkspaceScanContextByID(ctx context.Context, workspaceID string) (*WorkspaceScanContext, error) {
	q := url.Values{}
	q.Set("select", "id,slug,status")
	q.Set("id", "eq."+workspaceID)
	q.Set("limit", "1")

	var rows []struct {
		ID     string `json:"id"`
		Slug   string `json:"slug"`
		Status string `json:"status"`
	}
	if err := c.selectRows(ctx, "workspaces", q, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 || rows[0].Status != "active" {
		return nil, nil
	}
	return c.loadWorkspaceScanContext(ctx, rows[0].ID, rows[0].Slug)
}

func (c *Client) GetWorkspaceScanContextBySlug(ctx context.Context, workspaceSlug, userID string) (*WorkspaceScanContext, error) {
	slug := strings.ToLower(strings.TrimSpace(workspaceSlug))
	if slug == "" {
		return nil, nil
	}

	q := url.Values{}
	q.Set("select", "id,slug,status")
	q.Set("slug", "eq."+slug)
	q.Set("limit", "1")

	var rows []struct {
		ID     string `json:"id"`
		Slug   string `json:"slug"`
		Status string `json:"status"`
	}
	if err := c.selectRows(ctx, "workspaces", q, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, nil
	}

	member, err := c.IsWorkspaceMember(ctx, rows[0].ID, userID)
	if err != nil {
		return nil, err
	}
	if !member {
		return nil, nil
	}
	return c.loadWorkspaceScanContext(ctx, rows[0].ID, rows[0].Slug)
}

func (c *Client) loadWorkspaceScanContext(ctx context.Context, workspaceID, workspaceSlug string) (*WorkspaceScanContext, error) {
	q := url.Values{}
	q.Set("select", "brand_name,website_url,primary_industry")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("limit", "1")

	var brands []struct {
		BrandName       string `json:"brand_name"`
		WebsiteURL      string `json:"website_url"`
		PrimaryIndustry string `json:"primary_industry"`
	}
	if err := c.selectRows(ctx, "brand_profiles", q, &brands); err != nil {
		return nil, err
	}
	if len(brands) == 0 {
		return nil, nil
	}

	promptQ := url.Values{}
	promptQ.Set("select", "prompt_text")
	promptQ.Set("workspace_id", "eq."+workspaceID)
	promptQ.Set("order", "created_at.asc")

	var promptRows []struct {
		PromptText string `json:"prompt_text"`
	}
	if err := c.selectRows(ctx, "kb_prompts", promptQ, &promptRows); err != nil {
		return nil, err
	}

	promptTexts := uniqPromptTexts(promptRows)
	return &WorkspaceScanContext{
		WorkspaceID:   workspaceID,
		WorkspaceSlug: workspaceSlug,
		BrandName:     brands[0].BrandName,
		WebsiteURL:    brands[0].WebsiteURL,
		Industry:      brands[0].PrimaryIndustry,
		PromptTexts:   promptTexts,
	}, nil
}

func (c *Client) ListPromptMeta(ctx context.Context, workspaceID string) ([]PromptMeta, error) {
	q := url.Values{}
	q.Set("select", "prompt_text,created_at")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("order", "created_at.asc")

	var rows []struct {
		PromptText string `json:"prompt_text"`
		CreatedAt  string `json:"created_at"`
	}
	if err := c.selectRows(ctx, "kb_prompts", q, &rows); err != nil {
		return nil, err
	}
	out := make([]PromptMeta, 0, len(rows))
	for _, row := range rows {
		text := strings.TrimSpace(row.PromptText)
		if text == "" {
			continue
		}
		out = append(out, PromptMeta{PromptText: text, CreatedAt: row.CreatedAt})
	}
	return out, nil
}

func (c *Client) LoadBrandAliases(ctx context.Context, workspaceID string) ([]string, error) {
	q := url.Values{}
	q.Set("select", "brand_aliases")
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("limit", "1")

	var rows []struct {
		BrandAliases jsonStringSlice `json:"brand_aliases"`
	}
	if err := c.selectRows(ctx, "brand_profiles", q, &rows); err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, nil
	}
	return []string(rows[0].BrandAliases), nil
}

func (c *Client) CountMonthlySamples(ctx context.Context, workspaceID string) (int, error) {
	start := monthStartUTC()
	q := url.Values{}
	q.Set("workspace_id", "eq."+workspaceID)
	q.Set("sampled_at", "gte."+start)
	return c.countRows(ctx, "visibility_samples", q)
}

func uniqPromptTexts(rows []struct {
	PromptText string `json:"prompt_text"`
}) []string {
	seen := map[string]struct{}{}
	out := make([]string, 0, len(rows))
	for _, row := range rows {
		value := strings.TrimSpace(row.PromptText)
		if value == "" {
			continue
		}
		key := strings.ToLower(value)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, value)
	}
	return out
}

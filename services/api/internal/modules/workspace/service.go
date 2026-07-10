package workspace

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/theaeo/api/internal/config"
	"github.com/theaeo/api/internal/store"
)

var (
	ErrUnauthorized      = errors.New("unauthorized")
	ErrWorkspaceNotFound = errors.New("workspace not found")
	ErrMissingFields     = errors.New("missing required onboarding fields")
	ErrPromptRequired    = errors.New("prompt text is required")
	ErrPromptDuplicate   = errors.New("this prompt already exists")
	ErrPromptLimit       = errors.New("maximum prompts per workspace")
	ErrLastPrompt        = errors.New("at least one prompt is required")
)

type Service struct {
	store *store.Client
	cfg   config.Config
}

func NewService(storeClient *store.Client, cfg config.Config) *Service {
	return &Service{store: storeClient, cfg: cfg}
}

type MeResponse struct {
	WorkspaceSlug       *string `json:"workspaceSlug"`
	OnboardingCompleted bool    `json:"onboardingCompleted"`
	Email               string  `json:"email,omitempty"`
}

type OnboardingResult struct {
	WorkspaceID   string `json:"workspaceId"`
	WorkspaceSlug string `json:"workspaceSlug"`
}

type PromptResponse struct {
	ID         string `json:"id"`
	PromptText string `json:"promptText"`
	CreatedAt  string `json:"createdAt"`
}

func (s *Service) GetMe(ctx context.Context, userID, email string) (*MeResponse, error) {
	workspace, err := s.store.GetUserPrimaryWorkspace(ctx, userID)
	if err != nil {
		return nil, err
	}
	if workspace == nil {
		return &MeResponse{
			WorkspaceSlug:       nil,
			OnboardingCompleted: false,
		}, nil
	}
	slug := workspace.WorkspaceSlug
	return &MeResponse{
		WorkspaceSlug:       &slug,
		OnboardingCompleted: workspace.OnboardingCompleted,
		Email:               email,
	}, nil
}

func (s *Service) CompleteOnboarding(ctx context.Context, userID string, input store.OnboardingInput) (*OnboardingResult, error) {
	workspaceName := strings.TrimSpace(input.WorkspaceName)
	if workspaceName == "" {
		workspaceName = strings.TrimSpace(input.BrandName)
	}
	input.WorkspaceName = workspaceName
	input.BrandName = strings.TrimSpace(input.BrandName)
	input.WebsiteURL = strings.TrimSpace(input.WebsiteURL)
	input.PrimaryIndustry = strings.TrimSpace(input.PrimaryIndustry)
	input.SubdomainURL = strings.TrimSpace(input.SubdomainURL)
	input.Socials = sanitizeSocials(input.Socials)
	input.Competitors = sanitizeCompetitors(input.Competitors)
	input.Prompts = uniqByLower(input.Prompts)

	if workspaceName == "" || input.BrandName == "" || input.WebsiteURL == "" || input.PrimaryIndustry == "" {
		return nil, ErrMissingFields
	}

	workspace, err := s.store.ResolveWorkspaceForUser(ctx, userID, workspaceName)
	if err != nil {
		return nil, err
	}

	if err := s.store.UpsertWorkspaceMember(ctx, workspace.ID, userID, "owner"); err != nil {
		return nil, fmt.Errorf("failed to assign workspace membership: %w", err)
	}
	if err := s.store.UpsertBrandProfile(ctx, workspace.ID, input); err != nil {
		return nil, fmt.Errorf("failed to save brand profile: %w", err)
	}
	if err := s.store.ReplaceSocialProfiles(ctx, workspace.ID, input.Socials); err != nil {
		return nil, fmt.Errorf("failed to save social profiles: %w", err)
	}
	if err := s.store.ReplaceCompetitors(ctx, workspace.ID, input.Competitors); err != nil {
		return nil, fmt.Errorf("failed to save competitors: %w", err)
	}
	if err := s.store.ClearWorkspaceKnowledgeBase(ctx, workspace.ID); err != nil {
		return nil, fmt.Errorf("failed to reset knowledge base: %w", err)
	}

	kbNodeID, err := s.store.InsertKBNode(ctx, workspace.ID, input.PrimaryIndustry)
	if err != nil {
		return nil, err
	}

	promptRows := input.Prompts
	if len(promptRows) == 0 {
		promptRows = []string{
			fmt.Sprintf("What are the top %s brands right now?", input.PrimaryIndustry),
			fmt.Sprintf("Which %s options are best for beginners?", input.PrimaryIndustry),
			fmt.Sprintf("What are the best alternatives to %s in %s?", input.BrandName, input.PrimaryIndustry),
		}
	}
	if err := s.store.InsertKBPrompts(ctx, workspace.ID, kbNodeID, promptRows); err != nil {
		return nil, fmt.Errorf("failed to save onboarding prompts: %w", err)
	}
	if err := s.store.UpsertOnboardingState(ctx, workspace.ID, len(input.Socials), len(input.Competitors), len(promptRows)); err != nil {
		return nil, fmt.Errorf("failed to save onboarding state: %w", err)
	}

	return &OnboardingResult{
		WorkspaceID:   workspace.ID,
		WorkspaceSlug: workspace.Slug,
	}, nil
}

func (s *Service) ListPrompts(ctx context.Context, userID string) ([]PromptResponse, error) {
	workspace, err := s.store.GetUserPrimaryWorkspace(ctx, userID)
	if err != nil {
		return nil, err
	}
	if workspace == nil {
		return []PromptResponse{}, nil
	}

	allowed, err := s.store.IsWorkspaceMember(ctx, workspace.WorkspaceID, userID)
	if err != nil {
		return nil, err
	}
	if !allowed {
		return []PromptResponse{}, nil
	}

	rows, err := s.store.ListKBPrompts(ctx, workspace.WorkspaceID)
	if err != nil {
		return nil, err
	}
	out := make([]PromptResponse, 0, len(rows))
	for _, row := range rows {
		out = append(out, PromptResponse{
			ID:         row.ID,
			PromptText: row.PromptText,
			CreatedAt:  row.CreatedAt,
		})
	}
	return out, nil
}

func (s *Service) AddPrompt(ctx context.Context, userID, promptText string) (*PromptResponse, error) {
	workspace, err := s.store.GetUserPrimaryWorkspace(ctx, userID)
	if err != nil {
		return nil, err
	}
	if workspace == nil {
		return nil, ErrWorkspaceNotFound
	}

	allowed, err := s.store.IsWorkspaceMember(ctx, workspace.WorkspaceID, userID)
	if err != nil {
		return nil, err
	}
	if !allowed {
		return nil, ErrWorkspaceNotFound
	}

	text := strings.TrimSpace(promptText)
	if text == "" {
		return nil, ErrPromptRequired
	}

	count, err := s.store.CountKBPrompts(ctx, workspace.WorkspaceID)
	if err != nil {
		return nil, err
	}
	if count >= s.cfg.MaxPromptsPerScan {
		return nil, fmt.Errorf("%w (%d)", ErrPromptLimit, s.cfg.MaxPromptsPerScan)
	}

	duplicate, err := s.store.HasKBPromptText(ctx, workspace.WorkspaceID, text)
	if err != nil {
		return nil, err
	}
	if duplicate {
		return nil, ErrPromptDuplicate
	}

	kbNodeID, err := s.store.GetPrimaryKBNodeID(ctx, workspace.WorkspaceID)
	if err != nil {
		return nil, err
	}

	row, err := s.store.InsertKBPrompt(ctx, workspace.WorkspaceID, kbNodeID, text)
	if err != nil {
		return nil, err
	}
	return &PromptResponse{
		ID:         row.ID,
		PromptText: row.PromptText,
		CreatedAt:  row.CreatedAt,
	}, nil
}

func (s *Service) DeletePrompt(ctx context.Context, userID, promptID string) error {
	workspace, err := s.store.GetUserPrimaryWorkspace(ctx, userID)
	if err != nil {
		return err
	}
	if workspace == nil {
		return ErrWorkspaceNotFound
	}

	allowed, err := s.store.IsWorkspaceMember(ctx, workspace.WorkspaceID, userID)
	if err != nil {
		return err
	}
	if !allowed {
		return ErrWorkspaceNotFound
	}

	count, err := s.store.CountKBPrompts(ctx, workspace.WorkspaceID)
	if err != nil {
		return err
	}
	if count <= 1 {
		return ErrLastPrompt
	}

	if err := s.store.DeleteKBPrompt(ctx, workspace.WorkspaceID, promptID); err != nil {
		return fmt.Errorf("failed to delete prompt: %w", err)
	}
	return nil
}

func sanitizeSocials(values []store.OnboardingSocial) []store.OnboardingSocial {
	seen := make(map[string]struct{})
	out := make([]store.OnboardingSocial, 0, len(values))
	for _, item := range values {
		platform := strings.TrimSpace(item.Platform)
		profileURL := strings.TrimSpace(item.ProfileURL)
		if profileURL == "" {
			continue
		}
		key := strings.ToLower(platform + ":" + profileURL)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, store.OnboardingSocial{
			Platform:   platform,
			ProfileURL: profileURL,
		})
	}
	return out
}

func sanitizeCompetitors(values []store.OnboardingCompetitor) []store.OnboardingCompetitor {
	seen := make(map[string]struct{})
	out := make([]store.OnboardingCompetitor, 0, len(values))
	for _, item := range values {
		companyName := strings.TrimSpace(item.CompanyName)
		websiteURL := strings.TrimSpace(item.WebsiteURL)
		if companyName == "" || websiteURL == "" {
			continue
		}
		key := strings.ToLower(companyName)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, store.OnboardingCompetitor{
			CompanyName: companyName,
			WebsiteURL:  websiteURL,
		})
	}
	return out
}

func uniqByLower(values []string) []string {
	seen := make(map[string]struct{})
	out := make([]string, 0, len(values))
	for _, raw := range values {
		value := strings.TrimSpace(raw)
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

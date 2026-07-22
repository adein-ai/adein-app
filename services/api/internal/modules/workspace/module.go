package workspace

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/theaeo/api/internal/auth"
	"github.com/theaeo/api/internal/config"
	"github.com/theaeo/api/internal/httpx"
	"github.com/theaeo/api/internal/store"
)

type Module struct {
	cfg     config.Config
	logger  *slog.Logger
	service *Service
}

func NewModule(cfg config.Config, storeClient *store.Client, logger *slog.Logger) *Module {
	if logger == nil {
		logger = slog.Default()
	}
	return &Module{
		cfg:     cfg,
		logger:  logger,
		service: NewService(storeClient, cfg),
	}
}

func (m *Module) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /v1/onboarding/complete", m.handleCompleteOnboarding)
	mux.HandleFunc("GET /v1/workspace/me", m.handleWorkspaceMe)
	mux.HandleFunc("GET /v1/workspace/prompts", m.handleListPrompts)
	mux.HandleFunc("POST /v1/workspace/prompts", m.handleAddPrompt)
	mux.HandleFunc("DELETE /v1/workspace/prompts", m.handleDeletePrompt)
}

func (m *Module) handleWorkspaceMe(w http.ResponseWriter, r *http.Request) {
	user, err := m.authenticate(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Unauthorized"})
		return
	}

	payload, err := m.service.GetMe(r.Context(), user.ID, user.Email)
	if err != nil {
		m.logger.Error("workspace me failed", "error", err, "user", user.ID)
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Failed to load workspace"})
		return
	}

	if payload.WorkspaceSlug == nil {
		httpx.WriteJSON(w, http.StatusOK, map[string]any{
			"workspaceSlug":       nil,
			"onboardingCompleted": false,
		})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, payload)
}

func (m *Module) handleCompleteOnboarding(w http.ResponseWriter, r *http.Request) {
	user, err := m.authenticate(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Unauthorized"})
		return
	}

	var body struct {
		WorkspaceName   string `json:"workspaceName"`
		BrandName       string `json:"brandName"`
		WebsiteURL      string `json:"websiteUrl"`
		PrimaryIndustry string `json:"primaryIndustry"`
		SubdomainURL    string `json:"subdomainUrl"`
		Socials         []struct {
			Platform   string `json:"platform"`
			ProfileURL string `json:"profileUrl"`
		} `json:"socials"`
		Competitors []struct {
			CompanyName string `json:"companyName"`
			WebsiteURL  string `json:"websiteUrl"`
		} `json:"competitors"`
		Prompts []string `json:"prompts"`
	}
	if err := httpx.DecodeJSON(r, &body); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid request body"})
		return
	}

	socials := make([]store.OnboardingSocial, 0, len(body.Socials))
	for _, item := range body.Socials {
		socials = append(socials, store.OnboardingSocial{
			Platform:   item.Platform,
			ProfileURL: item.ProfileURL,
		})
	}
	competitors := make([]store.OnboardingCompetitor, 0, len(body.Competitors))
	for _, item := range body.Competitors {
		competitors = append(competitors, store.OnboardingCompetitor{
			CompanyName: item.CompanyName,
			WebsiteURL:  item.WebsiteURL,
		})
	}

	result, err := m.service.CompleteOnboarding(r.Context(), user.ID, store.OnboardingInput{
		WorkspaceName:   body.WorkspaceName,
		BrandName:       body.BrandName,
		WebsiteURL:      body.WebsiteURL,
		PrimaryIndustry: body.PrimaryIndustry,
		SubdomainURL:    body.SubdomainURL,
		Socials:         socials,
		Competitors:     competitors,
		Prompts:         body.Prompts,
	})
	if err != nil {
		status, message := mapServiceError(err)
		if status >= 500 {
			m.logger.Error("onboarding failed", "error", err, "user", user.ID)
		}
		httpx.WriteJSON(w, status, map[string]string{"error": message})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"ok":            true,
		"workspaceId":   result.WorkspaceID,
		"workspaceSlug": result.WorkspaceSlug,
	})
}

func (m *Module) handleListPrompts(w http.ResponseWriter, r *http.Request) {
	user, err := m.authenticate(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Unauthorized"})
		return
	}

	prompts, err := m.service.ListPrompts(r.Context(), user.ID)
	if err != nil {
		m.logger.Error("list prompts failed", "error", err, "user", user.ID)
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Failed to load prompts"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"prompts": prompts})
}

func (m *Module) handleAddPrompt(w http.ResponseWriter, r *http.Request) {
	user, err := m.authenticate(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Unauthorized"})
		return
	}

	var body struct {
		PromptText string `json:"promptText"`
	}
	if err := httpx.DecodeJSON(r, &body); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid request body"})
		return
	}

	prompt, err := m.service.AddPrompt(r.Context(), user.ID, body.PromptText)
	if err != nil {
		status, message := mapServiceError(err)
		httpx.WriteJSON(w, status, map[string]string{"error": message})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"prompt": prompt,
	})
}

func (m *Module) handleDeletePrompt(w http.ResponseWriter, r *http.Request) {
	user, err := m.authenticate(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Unauthorized"})
		return
	}

	promptID := strings.TrimSpace(r.URL.Query().Get("id"))
	if promptID == "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Prompt id is required"})
		return
	}

	if err := m.service.DeletePrompt(r.Context(), user.ID, promptID); err != nil {
		status, message := mapServiceError(err)
		httpx.WriteJSON(w, status, map[string]string{"error": message})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func mapServiceError(err error) (int, string) {
	switch {
	case errors.Is(err, ErrMissingFields):
		return http.StatusBadRequest, "Missing required onboarding fields"
	case errors.Is(err, ErrWorkspaceNotFound):
		return http.StatusNotFound, "Workspace not found"
	case errors.Is(err, ErrPromptRequired):
		return http.StatusBadRequest, "Prompt text is required"
	case errors.Is(err, ErrPromptDuplicate):
		return http.StatusBadRequest, "This prompt already exists"
	case errors.Is(err, ErrLastPrompt):
		return http.StatusBadRequest, "At least one prompt is required"
	case errors.Is(err, ErrPromptLimit):
		return http.StatusBadRequest, err.Error()
	default:
		if err != nil {
			slog.Error("workspace request failed", "error", err)
		}
		return http.StatusInternalServerError, "Request failed"
	}
}

func (m *Module) authenticate(r *http.Request) (*auth.User, error) {
	return auth.UserFromRequest(r, m.cfg.SupabaseURL, m.cfg.SupabaseServiceKey)
}

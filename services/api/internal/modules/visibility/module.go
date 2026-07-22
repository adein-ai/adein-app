package visibility

import (
	"crypto/subtle"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/theaeo/api/internal/auth"
	"github.com/theaeo/api/internal/config"
	"github.com/theaeo/api/internal/httpx"
	"github.com/theaeo/api/internal/llm"
	"github.com/theaeo/api/internal/modules/visibility/collector"
	"github.com/theaeo/api/internal/modules/visibility/dashboard"
	"github.com/theaeo/api/internal/modules/visibility/workscan"
	"github.com/theaeo/api/internal/store"
)

// Module owns visibility HTTP routes and background jobs.
// Add new API areas as sibling packages under internal/modules/.
type Module struct {
	cfg       config.Config
	logger    *slog.Logger
	dashboard *dashboard.Service
	collector *collector.Service
	workscan  *workscan.Service
}

func NewModule(
	cfg config.Config,
	storeClient *store.Client,
	scanner *llm.Scanner,
	logger *slog.Logger,
) *Module {
	if logger == nil {
		logger = slog.Default()
	}

	dashboardSvc := dashboard.NewService(storeClient, cfg)
	return &Module{
		cfg:       cfg,
		logger:    logger,
		dashboard: dashboardSvc,
		collector: collector.New(storeClient, scanner, cfg),
		workscan:  workscan.New(storeClient, scanner, dashboardSvc, cfg),
	}
}

func (m *Module) Collector() *collector.Service {
	return m.collector
}

func (m *Module) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /v1/dashboard", m.handleDashboard)
	mux.HandleFunc("POST /v1/scans/run-now", m.handleRunNow)
	mux.HandleFunc("POST /v1/cron/collect-samples", m.handleCollectSamples)
}

func (m *Module) handleDashboard(w http.ResponseWriter, r *http.Request) {
	user, err := m.authenticate(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Unauthorized"})
		return
	}

	workspaceSlug := strings.TrimSpace(r.URL.Query().Get("workspaceSlug"))
	if workspaceSlug == "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "workspaceSlug is required"})
		return
	}

	windowDays := parseWindowDaysQuery(r.URL.Query().Get("windowDays"))

	payload, err := m.dashboard.LoadDashboard(r.Context(), workspaceSlug, user.ID, windowDays)
	if err != nil {
		if errors.Is(err, dashboard.ErrNotFound) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Dashboard not found"})
			return
		}
		m.logger.Error("dashboard load failed", "error", err, "workspace", workspaceSlug, "user", user.ID)
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Failed to load dashboard"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, payload)
}

func (m *Module) handleRunNow(w http.ResponseWriter, r *http.Request) {
	user, err := m.authenticate(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Unauthorized"})
		return
	}

	var body struct {
		WorkspaceSlug string `json:"workspaceSlug"`
	}
	if err := httpx.DecodeJSON(r, &body); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid request body"})
		return
	}
	workspaceSlug := strings.TrimSpace(body.WorkspaceSlug)
	if workspaceSlug == "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "workspaceSlug is required"})
		return
	}

	payload, err := m.workscan.RunNow(r.Context(), workspaceSlug, user.ID)
	if err != nil {
		status, message := mapRunNowError(err)
		if status >= 500 {
			m.logger.Error("run now failed", "error", err, "workspace", workspaceSlug, "user", user.ID)
		}
		httpx.WriteJSON(w, status, map[string]string{"error": message})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"ok":        true,
		"dashboard": payload,
	})
}

func (m *Module) handleCollectSamples(w http.ResponseWriter, r *http.Request) {
	if m.cfg.CronSecret == "" {
		httpx.WriteJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "VISIBILITY_CRON_SECRET is not configured"})
		return
	}

	authHeader := strings.TrimSpace(r.Header.Get("Authorization"))
	expected := "Bearer " + m.cfg.CronSecret
	if subtle.ConstantTimeCompare([]byte(authHeader), []byte(expected)) != 1 {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Unauthorized"})
		return
	}

	result, err := m.collector.CollectAll(r.Context())
	if err != nil {
		m.logger.Error("collect samples failed", "error", err)
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Collection failed"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"ok":             true,
		"workspaces":     result["workspaces"],
		"samplesWritten": result["samplesWritten"],
		"failures":       result["failures"],
	})
}

func mapRunNowError(err error) (int, string) {
	if errors.Is(err, workscan.ErrNotFound) {
		return http.StatusNotFound, "Workspace not found"
	}
	if errors.Is(err, workscan.ErrNoPrompts) {
		return http.StatusBadRequest, err.Error()
	}
	if errors.Is(err, workscan.ErrNoLLMPlatforms) {
		return http.StatusServiceUnavailable, err.Error()
	}
	var llmErr *llm.RequestError
	if errors.As(err, &llmErr) {
		if llmErr.Status == 401 {
			return http.StatusUnauthorized, llmErr.Message
		}
		if llmErr.Status == 503 || strings.Contains(strings.ToLower(llmErr.Message), "not configured") {
			return http.StatusServiceUnavailable, llmErr.Message
		}
		return llmErr.Status, llmErr.Message
	}
	return http.StatusInternalServerError, "Failed to run scan"
}

func (m *Module) authenticate(r *http.Request) (*auth.User, error) {
	return auth.UserFromRequest(r, m.cfg.SupabaseURL, m.cfg.SupabaseServiceKey)
}

func parseWindowDaysQuery(raw string) int {
	value, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil {
		return 7
	}
	if value == 30 || value == 90 {
		return value
	}
	return 7
}

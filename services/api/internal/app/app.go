package app

import (
	"log/slog"
	"net/http"

	"github.com/theaeo/api/internal/config"
	"github.com/theaeo/api/internal/httpx"
	"github.com/theaeo/api/internal/llm"
	"github.com/theaeo/api/internal/modules/visibility"
	"github.com/theaeo/api/internal/modules/workspace"
	"github.com/theaeo/api/internal/store"
)

// App is the root backend application. Register feature modules here.
type App struct {
	cfg              config.Config
	logger           *slog.Logger
	mux              *http.ServeMux
	VisibilityModule *visibility.Module
	WorkspaceModule  *workspace.Module
}

func New(cfg config.Config, logger *slog.Logger) (*App, error) {
	if logger == nil {
		logger = slog.Default()
	}

	storeClient := store.NewClient(cfg.SupabaseURL, cfg.SupabaseServiceKey)
	scanner := llm.NewScanner(cfg, llm.NewClient(cfg))

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", handleHealth)
	mux.HandleFunc("GET /v1/health", handleHealth)

	visibilityModule := visibility.NewModule(cfg, storeClient, scanner, logger)
	visibilityModule.Register(mux)

	workspaceModule := workspace.NewModule(cfg, storeClient, logger)
	workspaceModule.Register(mux)

	return &App{
		cfg:              cfg,
		logger:           logger,
		mux:              mux,
		VisibilityModule: visibilityModule,
		WorkspaceModule:  workspaceModule,
	}, nil
}

func (a *App) Handler() http.Handler {
	return httpx.WithCORS(a.cfg.AllowedOrigins, a.mux)
}

func handleHealth(w http.ResponseWriter, _ *http.Request) {
	httpx.WriteJSON(w, http.StatusOK, map[string]string{
		"status": "ok",
		"service": "theaeo-api",
	})
}

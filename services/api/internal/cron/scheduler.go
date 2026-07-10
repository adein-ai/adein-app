package cron

import (
	"context"
	"log/slog"
	"time"

	"github.com/theaeo/api/internal/modules/visibility/collector"
)

func StartInternalScheduler(ctx context.Context, svc *collector.Service, logger *slog.Logger) {
	if logger == nil {
		logger = slog.Default()
	}

	ticker := time.NewTicker(1 * time.Minute)
	go func() {
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case now := <-ticker.C:
				if !isCollectionSlot(now.UTC()) {
					continue
				}
				result, err := svc.CollectAll(context.Background())
				if err != nil {
					logger.Error("internal cron collection failed", "error", err)
					continue
				}
				logger.Info("internal cron collection finished",
					"workspaces", result["workspaces"],
					"samplesWritten", result["samplesWritten"],
					"failures", result["failures"],
				)
			}
		}
	}()
}

func isCollectionSlot(now time.Time) bool {
	return now.Minute() == 0 && (now.Hour() == 6 || now.Hour() == 18)
}

import { Suspense } from "react";
import DashboardPageInner from "./DashboardPageInner";

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="dash-screen show">
          <div className="dash-app">
            <div className="dash-stub">
              <h1 className="dash-page-title">Loading workspace</h1>
            </div>
          </div>
        </div>
      }
    >
      <DashboardPageInner />
    </Suspense>
  );
}

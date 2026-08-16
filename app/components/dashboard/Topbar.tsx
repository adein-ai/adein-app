"use client";

import { BrandSwitcher } from "@/app/components/dashboard/BrandSwitcher";
import { NarratedLine } from "@/app/components/dashboard/NarratedLoading";
import { NotificationBell } from "@/app/components/dashboard/NotificationBell";
import { useDashTheme } from "@/app/components/dashboard/ThemeProvider";
import {
  buildPlatformFilterOptions,
  DATE_RANGE_OPTIONS,
  type DateRange,
  type PlatformFilter,
  type TopicFilter,
} from "@/lib/dashboard-ui";

interface TopbarProps {
  dateRange: DateRange;
  platform: PlatformFilter;
  /** Engine labels the server will actually contact, from /api/workspace/me.
   *  The filter greys out everything else instead of offering a scan that
   *  never ran. */
  activePlatforms: string[];
  topic: TopicFilter;
  topicOptions: { value: TopicFilter; label: string }[];
  scanning: boolean;
  userLabel: string;
  brandName: string;
  plan: string;
  workspaceKey: string;
  onDateRangeChange: (value: DateRange) => void;
  onPlatformChange: (value: PlatformFilter) => void;
  onTopicChange: (value: TopicFilter) => void;
  onRunNow: () => void;
  onLogout: () => void;
}

export function Topbar({
  dateRange,
  platform,
  activePlatforms,
  topic,
  topicOptions,
  scanning,
  userLabel,
  brandName,
  plan,
  workspaceKey,
  onDateRangeChange,
  onPlatformChange,
  onTopicChange,
  onRunNow,
  onLogout,
}: TopbarProps) {
  return (
    <header className="dash-topbar">
      <BrandSwitcher brandName={brandName} plan={plan} />

      <div className="dash-topbar-spacer" />

      <FilterSelect
        icon="calendar"
        value={dateRange}
        options={DATE_RANGE_OPTIONS}
        onChange={(v) => onDateRangeChange(v as DateRange)}
      />
      <FilterSelect
        icon="stack"
        value={platform}
        options={buildPlatformFilterOptions(activePlatforms)}
        onChange={(v) => onPlatformChange(v as PlatformFilter)}
      />
      <FilterSelect
        icon="folder"
        value={topic}
        options={topicOptions}
        onChange={(v) => onTopicChange(v as TopicFilter)}
      />

      <button
        type="button"
        className="dash-btn dash-btn-primary"
        onClick={onRunNow}
        disabled={scanning}
      >
        {scanning ? (
          <NarratedLine
            steps={[
              "Queuing engines…",
              "Sampling answers…",
              "Reading mentions…",
              "Scoring visibility…",
              "Finishing up…",
            ]}
            intervalMs={3200}
          />
        ) : (
          "Run now"
        )}
      </button>

      <ThemeToggle />

      <NotificationBell workspaceKey={workspaceKey} />

      <button
        type="button"
        className="dash-avatar"
        title="Log out"
        onClick={onLogout}
      >
        {userLabel}
      </button>
    </header>
  );
}

function ThemeToggle() {
  const { theme, toggleTheme } = useDashTheme();
  return (
    <button
      type="button"
      className="dash-icon-btn"
      title="Toggle light / dark"
      aria-label="Toggle light / dark theme"
      onClick={toggleTheme}
    >
      <i
        className={`ti ${theme === "dark" ? "ti-sun" : "ti-moon"}`}
        aria-hidden="true"
      />
    </button>
  );
}

function FilterSelect({
  icon,
  value,
  options,
  onChange,
}: {
  icon: "calendar" | "stack" | "folder";
  value: string;
  options: { value: string; label: string; disabled?: boolean }[];
  onChange: (value: string) => void;
}) {
  const label = options.find((o) => o.value === value)?.label ?? value;

  return (
    <label className="dash-filter-pill">
      <span className={`dash-filter-icon dash-filter-icon-${icon}`} aria-hidden />
      <select
        className="dash-filter-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      <span className="dash-filter-label">{label}</span>
      <span className="dash-chev" aria-hidden>
        ▾
      </span>
    </label>
  );
}

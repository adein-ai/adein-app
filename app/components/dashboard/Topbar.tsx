"use client";

import {
  DATE_RANGE_OPTIONS,
  PLATFORM_OPTIONS,
  type DateRange,
  type PlatformFilter,
  type TopicFilter,
} from "@/lib/dashboard-ui";

interface TopbarProps {
  dateRange: DateRange;
  platform: PlatformFilter;
  topic: TopicFilter;
  topicOptions: { value: TopicFilter; label: string }[];
  scanning: boolean;
  userLabel: string;
  onDateRangeChange: (value: DateRange) => void;
  onPlatformChange: (value: PlatformFilter) => void;
  onTopicChange: (value: TopicFilter) => void;
  onRunNow: () => void;
  onLogout: () => void;
}

export function Topbar({
  dateRange,
  platform,
  topic,
  topicOptions,
  scanning,
  userLabel,
  onDateRangeChange,
  onPlatformChange,
  onTopicChange,
  onRunNow,
  onLogout,
}: TopbarProps) {
  return (
    <header className="dash-topbar">
      <FilterSelect
        icon="calendar"
        value={dateRange}
        options={DATE_RANGE_OPTIONS}
        onChange={(v) => onDateRangeChange(v as DateRange)}
      />
      <FilterSelect
        icon="stack"
        value={platform}
        options={PLATFORM_OPTIONS}
        onChange={(v) => onPlatformChange(v as PlatformFilter)}
      />
      <FilterSelect
        icon="folder"
        value={topic}
        options={topicOptions}
        onChange={(v) => onTopicChange(v as TopicFilter)}
      />

      <div className="dash-topbar-spacer" />

      <span className="dash-filter-pill static">
        Competitors
        <span className="dash-chev" aria-hidden>
          ▾
        </span>
      </span>

      <button
        type="button"
        className="dash-btn dash-btn-primary"
        onClick={onRunNow}
        disabled={scanning}
      >
        {scanning ? "Scanning…" : "Run now"}
      </button>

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

function FilterSelect({
  icon,
  value,
  options,
  onChange,
}: {
  icon: "calendar" | "stack" | "folder";
  value: string;
  options: { value: string; label: string }[];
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
          <option key={opt.value} value={opt.value}>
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

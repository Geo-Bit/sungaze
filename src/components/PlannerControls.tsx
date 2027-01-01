import React, { useMemo, useState } from "react";
import type {
  DayTimeWindow,
  PlannerConfig,
  TimeBoundaryMode,
} from "../types/film.ts";
import type { DayFacet } from "../lib/filters.ts";
import {
  createDefaultPlannerConfig,
  formatMinutesToTime,
  getDayWindow,
  type ScheduleStats,
} from "../lib/scheduler.ts";

interface PlannerControlsProps {
  config: PlannerConfig;
  availableDays: DayFacet[];
  stats: ScheduleStats;
  showAlternates: boolean;
  onToggleAlternates: (next: boolean) => void;
  onChangeConfig: (next: PlannerConfig) => void;
  onExportIcs: () => void;
  onCopyItinerary: () => void;
  copyFeedback: string | null;
  editingDay: string | null;
  onEditDay: (date: string | null) => void;
}

const TIME_OPTIONS: number[] = [];
for (let m = 7 * 60; m <= 23 * 60 + 30; m += 30) {
  TIME_OPTIONS.push(m);
}
TIME_OPTIONS.push(24 * 60);

export const PlannerControls: React.FC<PlannerControlsProps> = ({
  config,
  availableDays,
  stats,
  showAlternates,
  onToggleAlternates,
  onChangeConfig,
  onExportIcs,
  onCopyItinerary,
  copyFeedback,
  editingDay,
  onEditDay,
}) => {
  const [presetFlash, setPresetFlash] = useState<string | null>(null);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const allDayDates = useMemo(
    () => availableDays.map((d) => d.date),
    [availableDays],
  );
  const selectedSet = useMemo(
    () => new Set(config.selectedDays),
    [config.selectedDays],
  );

  const applyPreset = (
    preset: "default" | "matinee_pass" | "workday_matinee",
    label: string,
  ) => {
    const base = createDefaultPlannerConfig(allDayDates, preset);
    // Preserve user pins/exclusions when switching constraints unless they explicitly reset pins
    onChangeConfig({
      ...base,
      pinnedSlots: config.pinnedSlots,
      excludedFilmIds: config.excludedFilmIds,
    });
    onEditDay(null);
    setPresetFlash(label);
    window.setTimeout(() => setPresetFlash(null), 2000);
  };

  const toggleDay = (date: string) => {
    const next = selectedSet.has(date)
      ? config.selectedDays.filter((d) => d !== date)
      : [...config.selectedDays, date].sort();
    onChangeConfig({ ...config, selectedDays: next });
    if (editingDay === date && selectedSet.has(date)) {
      onEditDay(null);
    }
  };

  const updateDefaultWindow = (patch: Partial<DayTimeWindow>) => {
    const nextWin = { ...config.defaultWindow, ...patch };
    onChangeConfig({ ...config, defaultWindow: nextWin });
  };

  const updateDayOverride = (date: string, patch: Partial<DayTimeWindow>) => {
    const current = getDayWindow(config, date);
    onChangeConfig({
      ...config,
      dayOverrides: {
        ...config.dayOverrides,
        [date]: { ...current, ...patch },
      },
    });
  };

  const clearDayOverride = (date: string) => {
    const nextOverrides = { ...config.dayOverrides };
    delete nextOverrides[date];
    onChangeConfig({ ...config, dayOverrides: nextOverrides });
  };

  const pinCount = Object.keys(config.pinnedSlots).length;
  const excludedCount = config.excludedFilmIds.length;
  const editingFacet = editingDay
    ? availableDays.find((d) => d.date === editingDay) ?? null
    : null;
  const editingWindow = editingDay ? getDayWindow(config, editingDay) : null;
  const hasOverrideOnEditingDay = Boolean(
    editingDay && config.dayOverrides[editingDay],
  );

  const summaryParts: string[] = [
    `${config.selectedDays.length} day${config.selectedDays.length === 1 ? "" : "s"}`,
    `${formatMinutesToTime(config.defaultWindow.startMin)}–${formatMinutesToTime(config.defaultWindow.endMin)}`,
  ];
  if (config.matineePassOnly) summaryParts.push("☀ Matinee");
  if (config.maxTotalTickets) summaryParts.push(`${config.maxTotalTickets} tix`);

  return (
    <section
      className={`planner-controls${mobileExpanded ? " mobile-expanded" : ""}`}
      aria-label="Schedule planner constraints"
    >
      {/* Compact mobile summary & toggle header (hidden on desktop) */}
      <div className="planner-mobile-bar">
        <button
          type="button"
          className={`planner-mobile-toggle${mobileExpanded ? " active" : ""}`}
          onClick={() => setMobileExpanded((v) => !v)}
          aria-expanded={mobileExpanded}
        >
          <span>⚙ Filters &amp; Presets</span>
          <span className="planner-mobile-summary">{summaryParts.join(" · ")}</span>
          <span className="planner-mobile-chevron" aria-hidden="true">
            {mobileExpanded ? "▴" : "▾"}
          </span>
        </button>
        <button
          type="button"
          className="nav-btn primary planner-mobile-ics"
          onClick={onExportIcs}
          disabled={stats.totalScheduled === 0}
          aria-label="Export schedule to calendar"
        >
          📅 .ics
        </button>
      </div>

      <div className="planner-controls-body">
      {/* Row 1: Presets & Export */}
      <div className="planner-controls-row top">
        <div className="planner-presets">
          <span className="planner-label">Presets</span>
          <button
            type="button"
            className="preset-btn mint"
            onClick={() => applyPreset("matinee_pass", "Matinee Pass applied")}
          >
            ☀ Matinee Pass (Jan 25–29 · 10 tix)
          </button>
          <button
            type="button"
            className="preset-btn"
            onClick={() => applyPreset("workday_matinee", "11 AM–4 PM applied")}
          >
            11 AM – 4 PM Matinees
          </button>
          <button
            type="button"
            className="preset-btn"
            onClick={() => applyPreset("default", "All festival days applied")}
          >
            All Days (Jan 21–31)
          </button>
          {presetFlash && <span className="inline-flash">{presetFlash}</span>}
        </div>

        <div className="planner-export-actions">
          {(pinCount > 0 || excludedCount > 0) && (
            <button
              type="button"
              className="nav-btn"
              onClick={() =>
                onChangeConfig({
                  ...config,
                  pinnedSlots: {},
                  excludedFilmIds: [],
                })
              }
              title="Clear all manual pins and restored removed films"
            >
              ↺ Reset Pins ({pinCount + excludedCount})
            </button>
          )}
          <button
            type="button"
            className="nav-btn"
            onClick={onCopyItinerary}
            disabled={stats.totalScheduled === 0}
          >
            📋 {copyFeedback ?? "Copy Itinerary"}
          </button>
          <button
            type="button"
            className="nav-btn primary"
            onClick={onExportIcs}
            disabled={stats.totalScheduled === 0}
          >
            📅 Export .ics
          </button>
        </div>
      </div>

      {/* Row 2: Attending Days */}
      <div className="planner-controls-row days">
        <span className="planner-label">Attending Days</span>
        <div className="day-pill-strip" role="group" aria-label="Attending festival days">
          {availableDays.map((day) => {
            const active = selectedSet.has(day.date);
            const hasOverride = Boolean(config.dayOverrides[day.date]);
            const shortLabel = day.label.replace(/,\s*Jan\s+/, " ");
            return (
              <div
                key={day.date}
                className={`day-pill-wrap${active ? " active" : ""}${
                  hasOverride ? " overridden" : ""
                }`}
              >
                <button
                  type="button"
                  className="day-pill-toggle"
                  aria-pressed={active}
                  onClick={() => toggleDay(day.date)}
                  title={
                    day.isMatineeWindow
                      ? `${day.label} (Matinee Pass day)`
                      : day.label
                  }
                >
                  {day.isMatineeWindow && (
                    <span className="day-sun" aria-hidden="true">
                      ☀
                    </span>
                  )}
                  <span>{shortLabel}</span>
                </button>
                {active && (
                  <button
                    type="button"
                    className={`day-override-btn${
                      editingDay === day.date ? " editing" : ""
                    }`}
                    onClick={() =>
                      onEditDay(editingDay === day.date ? null : day.date)
                    }
                    aria-label={`Custom hours for ${day.label}`}
                    title={
                      hasOverride
                        ? `Custom hours set (${formatMinutesToTime(
                            config.dayOverrides[day.date].startMin,
                          )} – ${formatMinutesToTime(
                            config.dayOverrides[day.date].endMin,
                          )})`
                        : `Set custom hours for ${day.label}`
                    }
                  >
                    {hasOverride ? "●" : "⏱"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Optional inline Per-Day Time Override Popover */}
      {editingDay && editingFacet && editingWindow && (
        <div className="day-override-bar" role="region" aria-label={`Custom hours for ${editingFacet.label}`}>
          <span>
            <strong>{editingFacet.label}</strong> custom availability (MT):
          </span>
          <label className="compact-field">
            <span>From</span>
            <select
              className="control-select compact"
              aria-label={`${editingFacet.label} start time`}
              value={editingWindow.startMin}
              onChange={(e) =>
                updateDayOverride(editingDay, {
                  startMin: Number(e.target.value),
                })
              }
            >
              {TIME_OPTIONS.slice(0, -1).map((m) => (
                <option key={m} value={m}>
                  {formatMinutesToTime(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="compact-field">
            <span>To</span>
            <select
              className="control-select compact"
              aria-label={`${editingFacet.label} end time`}
              value={editingWindow.endMin}
              onChange={(e) =>
                updateDayOverride(editingDay, {
                  endMin: Number(e.target.value),
                })
              }
            >
              {TIME_OPTIONS.slice(1).map((m) => (
                <option key={m} value={m}>
                  {formatMinutesToTime(m)}
                </option>
              ))}
            </select>
          </label>
          {hasOverrideOnEditingDay && (
            <button
              type="button"
              className="synopsis-toggle"
              onClick={() => clearDayOverride(editingDay)}
            >
              Use default window
            </button>
          )}
          <button
            type="button"
            className="synopsis-toggle"
            style={{ marginLeft: "auto" }}
            onClick={() => onEditDay(null)}
          >
            Done
          </button>
        </div>
      )}

      {/* Row 3: Default Time Window, Boundary Mode, Buffer, Caps, Options */}
      <div className="planner-controls-row params">
        <label className="compact-field">
          <span>Available (MT)</span>
          <select
            className="control-select compact"
            aria-label="Default available start time"
            value={config.defaultWindow.startMin}
            onChange={(e) =>
              updateDefaultWindow({ startMin: Number(e.target.value) })
            }
          >
            {TIME_OPTIONS.slice(0, -1).map((m) => (
              <option key={m} value={m}>
                {formatMinutesToTime(m)}
              </option>
            ))}
          </select>
        </label>

        <span className="time-dash">–</span>

        <select
          className="control-select compact"
          aria-label="Default available end time"
          value={config.defaultWindow.endMin}
          onChange={(e) =>
            updateDefaultWindow({ endMin: Number(e.target.value) })
          }
        >
          {TIME_OPTIONS.slice(1).map((m) => (
            <option key={m} value={m}>
              {formatMinutesToTime(m)}
            </option>
          ))}
        </select>

        <div
          className="segmented-mini"
          role="group"
          aria-label="End time boundary mode"
        >
          {(
            [
              { value: "finish_by", label: "Finish by end" },
              { value: "start_before", label: "Start before end" },
            ] as Array<{ value: TimeBoundaryMode; label: string }>
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`seg-mini-btn${
                config.timeMode === opt.value ? " active" : ""
              }`}
              aria-pressed={config.timeMode === opt.value}
              onClick={() => onChangeConfig({ ...config, timeMode: opt.value })}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label className="compact-field">
          <span>Buffer</span>
          <select
            className="control-select compact"
            aria-label="Transit and Q&A buffer"
            value={config.bufferMinutes}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                bufferMinutes: Number(e.target.value),
              })
            }
          >
            {[0, 15, 30, 45, 60].map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </label>

        <label className="compact-field">
          <span>Max tickets</span>
          <input
            type="number"
            min={1}
            max={50}
            className="control-input compact num"
            aria-label="Max total tickets"
            placeholder="∞"
            value={config.maxTotalTickets ?? ""}
            onChange={(e) => {
              const raw = e.target.value.trim();
              const parsed = raw ? Math.max(1, Math.floor(Number(raw))) : null;
              onChangeConfig({
                ...config,
                maxTotalTickets:
                  parsed && Number.isFinite(parsed) ? parsed : null,
              });
            }}
          />
        </label>

        <label className="compact-field">
          <span>Max/day</span>
          <select
            className="control-select compact"
            aria-label="Max screenings per day"
            value={config.maxPerDay ?? ""}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                maxPerDay: e.target.value ? Number(e.target.value) : null,
              })
            }
          >
            <option value="">∞</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}/day
              </option>
            ))}
          </select>
        </label>

        <label className="checkbox-label planner-check">
          <input
            type="checkbox"
            checked={config.matineePassOnly}
            onChange={(e) =>
              onChangeConfig({ ...config, matineePassOnly: e.target.checked })
            }
          />
          ☀ Matinee Pass only
        </label>

        <label className="checkbox-label planner-check">
          <input
            type="checkbox"
            checked={config.includeInterested}
            onChange={(e) =>
              onChangeConfig({ ...config, includeInterested: e.target.checked })
            }
          />
          Fill w/ Interested
        </label>

        <label className="checkbox-label planner-check">
          <input
            type="checkbox"
            checked={showAlternates}
            onChange={(e) => onToggleAlternates(e.target.checked)}
          />
          Show Alternates
        </label>
      </div>
      </div>
    </section>
  );
};

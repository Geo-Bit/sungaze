import React, { useEffect, useMemo, useState } from "react";
import type { EnrichedFilm, FilmReview, PlannerConfig } from "../types/film.ts";
import type { DayFacet } from "../lib/filters.ts";
import {
  formatMinutesToTime,
  getDayWindow,
  slotsConflict,
  type EvaluatedSlot,
  type ScheduledItem,
} from "../lib/scheduler.ts";

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(max-width: 767px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}

interface ScheduleCalendarProps {
  config: PlannerConfig;
  selectedDayFacets: DayFacet[];
  scheduled: ScheduledItem[];
  alternateSlotsByFilm: Record<string, EvaluatedSlot[]>;
  allFilmsById: Map<string, EnrichedFilm>;
  reviews: Record<string, FilmReview>;
  showAlternates: boolean;
  inspectedFilmId: string | null;
  onInspectFilm: (filmId: string | null) => void;
  onEditDay: (date: string) => void;
  onPinSlot: (filmId: string, slotId: string) => void;
  onUnpinFilm: (filmId: string) => void;
  onExcludeFilm: (filmId: string) => void;
  onOpenInScreeningRoom: (filmId: string) => void;
}

const HOUR_HEIGHT_PX = 68;

const STATUS_ICON: Record<ScheduledItem["status"], string> = {
  must_see: "★",
  roulette: "🎲",
  interested: "✓",
};

function formatHourAxis(hour24: number): string {
  const h = hour24 % 24;
  if (h === 0) return "12 AM";
  if (h < 12) return `${h} AM`;
  if (h === 12) return "12 PM";
  return `${h - 12} PM`;
}

export const ScheduleCalendar: React.FC<ScheduleCalendarProps> = ({
  config,
  selectedDayFacets,
  scheduled,
  alternateSlotsByFilm,
  allFilmsById,
  reviews,
  showAlternates,
  inspectedFilmId,
  onInspectFilm,
  onEditDay,
  onPinSlot,
  onUnpinFilm,
  onExcludeFilm,
  onOpenInScreeningRoom,
}) => {
  const isMobile = useIsMobileViewport();
  const [mobileView, setMobileView] = useState<"agenda" | "grid">("agenda");
  const [activeAgendaDay, setActiveAgendaDay] = useState<string>("all");

  useEffect(() => {
    if (
      activeAgendaDay !== "all" &&
      !selectedDayFacets.some((d) => d.date === activeAgendaDay)
    ) {
      setActiveAgendaDay("all");
    }
  }, [activeAgendaDay, selectedDayFacets]);

  // Compute a tight, readable vertical hour span covering active windows and scheduled screenings
  const { startHour, endHour } = useMemo(() => {
    let minM = config.defaultWindow.startMin;
    let maxM = config.defaultWindow.endMin;

    for (const day of selectedDayFacets) {
      const win = getDayWindow(config, day.date);
      if (win.endMin > win.startMin) {
        minM = Math.min(minM, win.startMin);
        maxM = Math.max(maxM, win.endMin);
      }
    }
    for (const item of scheduled) {
      minM = Math.min(minM, item.startMin);
      maxM = Math.max(maxM, item.endMin);
    }

    const sH = Math.max(7, Math.min(20, Math.floor(minM / 60)));
    const eH = Math.min(24, Math.max(sH + 6, Math.ceil(maxM / 60)));
    return { startHour: sH, endHour: eH };
  }, [config, selectedDayFacets, scheduled]);

  const hours = useMemo(() => {
    const out: number[] = [];
    for (let h = startHour; h < endHour; h++) out.push(h);
    return out;
  }, [startHour, endHour]);

  const gridStartMin = startHour * 60;
  const gridEndMin = endHour * 60;
  const totalHeightPx = (endHour - startHour) * HOUR_HEIGHT_PX;

  const scheduledByDay = useMemo(() => {
    const map = new Map<string, ScheduledItem[]>();
    for (const item of scheduled) {
      const list = map.get(item.slot.date) ?? [];
      list.push(item);
      map.set(item.slot.date, list);
    }
    return map;
  }, [scheduled]);

  const scheduledSlotIds = useMemo(
    () => new Set(scheduled.map((s) => s.slotId)),
    [scheduled],
  );

  // Ghost slots when "Show Alternates" is toggled OR for the currently inspected film
  const ghostSlotsByDay = useMemo(() => {
    const map = new Map<
      string,
      Array<{ film: EnrichedFilm; evalSlot: EvaluatedSlot; focused: boolean }>
    >();
    const targetFilmIds = showAlternates
      ? Object.keys(alternateSlotsByFilm)
      : inspectedFilmId
        ? [inspectedFilmId]
        : [];

    for (const fid of targetFilmIds) {
      const film = allFilmsById.get(fid);
      if (!film) continue;
      for (const evalSlot of alternateSlotsByFilm[fid] ?? []) {
        if (!evalSlot.eligible) continue;
        if (scheduledSlotIds.has(evalSlot.slotId)) continue;
        const list = map.get(evalSlot.slot.date) ?? [];
        list.push({
          film,
          evalSlot,
          focused: fid === inspectedFilmId,
        });
        map.set(evalSlot.slot.date, list);
      }
    }
    return map;
  }, [showAlternates, inspectedFilmId, alternateSlotsByFilm, allFilmsById, scheduledSlotIds]);

  const inspectedItem = inspectedFilmId
    ? scheduled.find((s) => s.film.id === inspectedFilmId) ?? null
    : null;
  const inspectedAllSlots = inspectedItem
    ? alternateSlotsByFilm[inspectedItem.film.id] ?? []
    : [];

  if (selectedDayFacets.length === 0) {
    return (
      <div className="calendar-empty">
        <h3>No festival days selected</h3>
        <p>Toggle one or more days above (Jan 21–31) to build your Sundance schedule.</p>
      </div>
    );
  }

  const showAgenda = isMobile && mobileView === "agenda";
  const agendaDays =
    activeAgendaDay === "all"
      ? selectedDayFacets
      : selectedDayFacets.filter((d) => d.date === activeAgendaDay);

  return (
    <div className="calendar-area">
      {isMobile && (
        <div className="mobile-cal-toolbar">
          <div className="segmented-mini" role="group" aria-label="Schedule display mode">
            <button
              type="button"
              className={`seg-mini-btn${mobileView === "agenda" ? " active" : ""}`}
              aria-pressed={mobileView === "agenda"}
              onClick={() => setMobileView("agenda")}
            >
              Agenda
            </button>
            <button
              type="button"
              className={`seg-mini-btn${mobileView === "grid" ? " active" : ""}`}
              aria-pressed={mobileView === "grid"}
              onClick={() => setMobileView("grid")}
            >
              Time Grid
            </button>
          </div>
          <span className="mobile-cal-count">
            {scheduled.length} screening{scheduled.length === 1 ? "" : "s"}
          </span>
        </div>
      )}

      {showAgenda ? (
        <div className="mobile-agenda-shell">
          <div className="agenda-day-tabs" role="tablist" aria-label="Filter agenda by day">
            <button
              type="button"
              role="tab"
              aria-selected={activeAgendaDay === "all"}
              className={`agenda-day-tab${activeAgendaDay === "all" ? " active" : ""}`}
              onClick={() => setActiveAgendaDay("all")}
            >
              All ({scheduled.length})
            </button>
            {selectedDayFacets.map((day) => {
              const count = (scheduledByDay.get(day.date) ?? []).length;
              const shortLabel = day.label.replace(/,\s*Jan\s+/, " ");
              return (
                <button
                  key={day.date}
                  type="button"
                  role="tab"
                  aria-selected={activeAgendaDay === day.date}
                  className={`agenda-day-tab${activeAgendaDay === day.date ? " active" : ""}`}
                  onClick={() => setActiveAgendaDay(day.date)}
                >
                  {day.isMatineeWindow && <span className="day-sun">☀ </span>}
                  {shortLabel} ({count})
                </button>
              );
            })}
          </div>

          <div className="agenda-day-groups">
            {agendaDays.map((day) => {
              const dayItems = [...(scheduledByDay.get(day.date) ?? [])].sort(
                (a, b) => a.startMin - b.startMin,
              );
              const win = getDayWindow(config, day.date);
              const hasOverride = Boolean(config.dayOverrides[day.date]);
              return (
                <section key={day.date} className="agenda-day-group" aria-label={`${day.label} agenda`}>
                  <div className="agenda-day-head">
                    <span className="agenda-day-title">
                      {day.isMatineeWindow && <span className="day-sun">☀ </span>}
                      {day.label}
                    </span>
                    <button
                      type="button"
                      className="cal-day-window-btn"
                      onClick={() => onEditDay(day.date)}
                    >
                      {formatMinutesToTime(win.startMin)}–{formatMinutesToTime(win.endMin)}
                      {hasOverride ? " · custom" : ""}
                    </button>
                  </div>

                  {dayItems.length === 0 ? (
                    <div className="agenda-day-empty">No screenings scheduled</div>
                  ) : (
                    <div className="agenda-cards">
                      {dayItems.map((item) => {
                        const isSelected = inspectedFilmId === item.film.id;
                        return (
                          <button
                            key={item.slotId}
                            type="button"
                            className={`agenda-card status-${item.status}${
                              item.pinnedConflict ? " conflict" : ""
                            }${isSelected ? " selected" : ""}`}
                            onClick={() =>
                              onInspectFilm(isSelected ? null : item.film.id)
                            }
                          >
                            <div className="agenda-card-top">
                              <span className="agenda-card-time">
                                {STATUS_ICON[item.status]}{" "}
                                {formatMinutesToTime(item.startMin)} –{" "}
                                {formatMinutesToTime(item.endMin)}
                              </span>
                              <span className="agenda-card-badges">
                                {item.slot.isMatineePass && (
                                  <span className="agenda-matinee-tag" title="Matinee Pass">
                                    ☀
                                  </span>
                                )}
                                {item.pinnedConflict && (
                                  <span className="cal-conflict-tag" title="Overlaps another pinned screening">
                                    ⚠
                                  </span>
                                )}
                                {item.isPinned && <span title="Pinned showing">📌</span>}
                              </span>
                            </div>
                            <div className="agenda-card-title">{item.film.name}</div>
                            <div className="agenda-card-meta">
                              {item.slot.venue ?? "Boulder"} · {item.film.runtime} min
                              {item.eligibleSlotCount > 1
                                ? ` · ${item.eligibleSlotCount} slots`
                                : ""}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      ) : (
      <div className="calendar-scroll">
        <div
          className="calendar-grid"
          style={{
            gridTemplateColumns: `64px repeat(${selectedDayFacets.length}, minmax(175px, 1fr))`,
          }}
        >
          {/* Sticky top-left corner */}
          <div className="cal-corner">MT</div>

          {/* Day Headers */}
          {selectedDayFacets.map((day) => {
            const dayItems = scheduledByDay.get(day.date) ?? [];
            const win = getDayWindow(config, day.date);
            const hasOverride = Boolean(config.dayOverrides[day.date]);
            return (
              <div
                key={day.date}
                className={`cal-day-header${hasOverride ? " overridden" : ""}`}
              >
                <div className="cal-day-title-row">
                  <span className="cal-day-name">
                    {day.isMatineeWindow && (
                      <span className="day-sun" title="Matinee Pass day">
                        ☀{" "}
                      </span>
                    )}
                    {day.label}
                  </span>
                  <span className="cal-day-count">{dayItems.length}</span>
                </div>
                <button
                  type="button"
                  className="cal-day-window-btn"
                  onClick={() => onEditDay(day.date)}
                  title="Edit custom hours for this day"
                >
                  {formatMinutesToTime(win.startMin)} –{" "}
                  {formatMinutesToTime(win.endMin)}
                  {hasOverride ? " · custom" : ""}
                </button>
              </div>
            );
          })}

          {/* Left Time Axis */}
          <div
            className="cal-time-axis"
            style={{ height: `${totalHeightPx}px` }}
          >
            {hours.map((h) => (
              <div
                key={h}
                className="cal-time-tick"
                style={{
                  top: `${(h - startHour) * HOUR_HEIGHT_PX}px`,
                  height: `${HOUR_HEIGHT_PX}px`,
                }}
              >
                <span>{formatHourAxis(h)}</span>
              </div>
            ))}
          </div>

          {/* Day Columns */}
          {selectedDayFacets.map((day) => {
            const dayItems = scheduledByDay.get(day.date) ?? [];
            const ghosts = ghostSlotsByDay.get(day.date) ?? [];
            const win = getDayWindow(config, day.date);

            const beforeWinHeight =
              Math.max(0, Math.min(gridEndMin, win.startMin) - gridStartMin) *
              (HOUR_HEIGHT_PX / 60);
            const afterWinStart = Math.max(gridStartMin, Math.min(gridEndMin, win.endMin));
            const afterWinTop = (afterWinStart - gridStartMin) * (HOUR_HEIGHT_PX / 60);
            const afterWinHeight = Math.max(0, totalHeightPx - afterWinTop);

            // Detect side-by-side layout only if two pinned blocks overlap
            const columnMeta = dayItems.map((item, idx) => {
              const overlapsOther = dayItems.some(
                (other, oIdx) =>
                  idx !== oIdx &&
                  item.startMin < other.endMin &&
                  other.startMin < item.endMin,
              );
              return { overlapsOther, lane: overlapsOther ? idx % 2 : 0 };
            });

            return (
              <div
                key={day.date}
                className="cal-day-col"
                style={{ height: `${totalHeightPx}px` }}
                aria-label={`${day.label} schedule`}
              >
                {/* Horizontal hour grid lines */}
                {hours.map((h) => (
                  <div
                    key={h}
                    className="cal-hour-line"
                    style={{ top: `${(h - startHour) * HOUR_HEIGHT_PX}px` }}
                  />
                ))}

                {/* Shaded unavailable window bands */}
                {beforeWinHeight > 0 && (
                  <div
                    className="cal-unavailable"
                    style={{ top: 0, height: `${beforeWinHeight}px` }}
                  />
                )}
                {afterWinHeight > 0 && (
                  <div
                    className="cal-unavailable"
                    style={{
                      top: `${afterWinTop}px`,
                      height: `${afterWinHeight}px`,
                    }}
                  />
                )}

                {/* Alternate showing ghost blocks */}
                {ghosts.map(({ film, evalSlot, focused }) => {
                  const top =
                    ((evalSlot.startMin - gridStartMin) / 60) * HOUR_HEIGHT_PX;
                  const height = Math.max(
                    32,
                    ((evalSlot.endMin - evalSlot.startMin) / 60) * HOUR_HEIGHT_PX,
                  );
                  return (
                    <button
                      key={`ghost-${evalSlot.slotId}`}
                      type="button"
                      className={`cal-ghost-block${focused ? " focused" : ""}`}
                      style={{ top: `${top}px`, height: `${height}px` }}
                      onClick={() => onPinSlot(film.id, evalSlot.slotId)}
                      title={`Click to pin ${film.name} at ${evalSlot.slot.timeLabel}${
                        evalSlot.slot.venue ? ` (${evalSlot.slot.venue})` : ""
                      }`}
                    >
                      <span className="cal-ghost-title">
                        Alt: {film.name}
                      </span>
                      <span className="cal-ghost-meta">
                        {evalSlot.slot.timeLabel}
                        {evalSlot.slot.venue ? ` · ${evalSlot.slot.venue}` : ""}
                      </span>
                    </button>
                  );
                })}

                {/* Scheduled Film Blocks */}
                {dayItems.map((item, idx) => {
                  const top =
                    ((item.startMin - gridStartMin) / 60) * HOUR_HEIGHT_PX;
                  const height = Math.max(
                    44,
                    ((item.endMin - item.startMin) / 60) * HOUR_HEIGHT_PX,
                  );
                  const meta = columnMeta[idx];
                  const isSelected = inspectedFilmId === item.film.id;

                  return (
                    <button
                      key={item.slotId}
                      type="button"
                      className={`cal-block status-${item.status}${
                        item.isPinned ? " pinned" : ""
                      }${item.pinnedConflict ? " conflict" : ""}${
                        isSelected ? " selected" : ""
                      }`}
                      style={{
                        top: `${top}px`,
                        height: `${height}px`,
                        ...(meta.overlapsOther
                          ? {
                              width: "calc(50% - 6px)",
                              left: meta.lane === 0 ? "4px" : "calc(50% + 2px)",
                              right: "auto",
                            }
                          : {}),
                      }}
                      onClick={() =>
                        onInspectFilm(isSelected ? null : item.film.id)
                      }
                    >
                      <div className="cal-block-head">
                        <span className="cal-block-time">
                          {STATUS_ICON[item.status]}{" "}
                          {formatMinutesToTime(item.startMin)}–
                          {formatMinutesToTime(item.endMin)}
                        </span>
                        <span className="cal-block-icons">
                          {item.pinnedConflict && (
                            <span className="cal-conflict-tag" title="Overlaps another pinned screening">
                              ⚠
                            </span>
                          )}
                          {item.isPinned && (
                            <span title="Pinned showing">📌</span>
                          )}
                        </span>
                      </div>
                      <div className="cal-block-title">{item.film.name}</div>
                      <div className="cal-block-meta">
                        {item.slot.venue ?? "Boulder"}
                        {item.eligibleSlotCount > 1
                          ? ` · ${item.eligibleSlotCount} slots`
                          : ""}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* Slot Inspector Drawer/Bar when a scheduled block is clicked */}
      {inspectedItem && (
        <div
          className="slot-inspector"
          role="region"
          aria-label={`Inspect ${inspectedItem.film.name}`}
        >
          <div className="slot-inspector-head">
            <div>
              <div className="badge-row" style={{ marginBottom: 4 }}>
                <span className={`pill pill-status-${inspectedItem.status}`}>
                  {inspectedItem.status === "must_see"
                    ? "★ Must See"
                    : inspectedItem.status === "roulette"
                      ? "🎲 Blind Roulette"
                      : "✓ Interested"}
                </span>
                <span className="pill pill-meta">
                  {inspectedItem.film.sections[0]} · {inspectedItem.film.runtime} min
                </span>
                {inspectedItem.slot.isMatineePass && (
                  <span className="pill pill-online">☀ Matinee Pass</span>
                )}
              </div>
              <h3 className="slot-inspector-title">
                {inspectedItem.film.name}
              </h3>
              <div className="slot-inspector-sub">
                Scheduled: <strong>{inspectedItem.slot.dayLabel}</strong> ·{" "}
                {formatMinutesToTime(inspectedItem.startMin)} –{" "}
                {formatMinutesToTime(inspectedItem.endMin)}
                {inspectedItem.slot.venue ? ` · ${inspectedItem.slot.venue}` : ""}
                {reviews[inspectedItem.film.id]?.note
                  ? ` · Note: “${reviews[inspectedItem.film.id].note}”`
                  : ""}
              </div>
            </div>

            <div className="btn-row">
              {inspectedItem.isPinned ? (
                <button
                  type="button"
                  className="nav-btn"
                  onClick={() => onUnpinFilm(inspectedItem.film.id)}
                >
                  Unpin Showing
                </button>
              ) : (
                <button
                  type="button"
                  className="nav-btn accent-amber"
                  onClick={() =>
                    onPinSlot(inspectedItem.film.id, inspectedItem.slotId)
                  }
                >
                  📌 Pin Showing
                </button>
              )}

              <button
                type="button"
                className="nav-btn"
                onClick={() => onOpenInScreeningRoom(inspectedItem.film.id)}
              >
                Open in Screening Room
              </button>

              <button
                type="button"
                className="nav-btn danger"
                onClick={() => {
                  onExcludeFilm(inspectedItem.film.id);
                  onInspectFilm(null);
                }}
              >
                Remove
              </button>

              <button
                type="button"
                className="close-btn"
                onClick={() => onInspectFilm(null)}
                aria-label="Close slot inspector"
              >
                ✕
              </button>
            </div>
          </div>

          {inspectedAllSlots.length > 1 && (
            <div className="slot-switch-list">
              <span className="planner-label">All Boulder Showings (click to switch &amp; pin)</span>
              <div className="slot-switch-grid">
                {inspectedAllSlots.map((ev) => {
                  const isCurrent = ev.slotId === inspectedItem.slotId;
                  const blockers = ev.eligible
                    ? scheduled.filter(
                        (other) =>
                          other.film.id !== inspectedItem.film.id &&
                          slotsConflict(
                            {
                              date: other.slot.date,
                              startMin: other.startMin,
                              endMin: other.endMin,
                            },
                            {
                              date: ev.slot.date,
                              startMin: ev.startMin,
                              endMin: ev.endMin,
                            },
                            config.bufferMinutes,
                          ),
                      )
                    : [];

                  return (
                    <button
                      key={ev.slotId}
                      type="button"
                      className={`slot-switch-btn${isCurrent ? " current" : ""}${
                        !ev.eligible ? " disabled" : ""
                      }`}
                      disabled={!ev.eligible || isCurrent}
                      onClick={() => onPinSlot(inspectedItem.film.id, ev.slotId)}
                    >
                      <span className="slot-switch-time">
                        {ev.slot.isMatineePass ? "☀ " : ""}
                        {ev.slot.dayLabel} · {ev.slot.timeLabel}
                      </span>
                      <span className="slot-switch-venue">
                        {ev.slot.venue ?? "Boulder"}
                      </span>
                      <span className="slot-switch-state">
                        {isCurrent
                          ? "Current"
                          : !ev.eligible
                            ? ev.ineligibleReason === "day"
                              ? "Day off"
                              : ev.ineligibleReason === "matinee"
                                ? "Non-matinee"
                                : "Outside hours"
                            : blockers.length === 0
                              ? "Open slot"
                              : `Moves ${blockers[0].film.name}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

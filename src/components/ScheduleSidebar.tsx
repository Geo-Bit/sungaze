import React from "react";
import type { PlannerConfig } from "../types/film.ts";
import type {
  ScheduleStats,
  UnscheduledItem,
  UnscheduledReason,
} from "../lib/scheduler.ts";

interface ScheduleSidebarProps {
  config: PlannerConfig;
  stats: ScheduleStats;
  unscheduled: UnscheduledItem[];
  onPinSlot: (filmId: string, slotId: string) => void;
  onRestoreFilm: (filmId: string) => void;
  onOpenInScreeningRoom: (filmId: string) => void;
}

const REASON_LABELS: Record<UnscheduledReason, string> = {
  conflict: "Time Conflict",
  ticket_limit: "Ticket Cap",
  outside_constraints: "Outside Window",
  no_screenings: "No In-Person Slot",
  excluded: "Removed",
};

const STATUS_ICON: Record<UnscheduledItem["status"], string> = {
  must_see: "★",
  roulette: "🎲",
  interested: "✓",
};

export const ScheduleSidebar: React.FC<ScheduleSidebarProps> = ({
  config,
  stats,
  unscheduled,
  onPinSlot,
  onRestoreFilm,
  onOpenInScreeningRoom,
}) => {
  return (
    <aside className="planner-sidebar" aria-label="Schedule summary and unscheduled picks">
      <div className="planner-scorecard">
        <h3>Itinerary Summary</h3>
        <div className="scorecard-grid">
          <div className="score-tile must">
            <span className="score-val">
              {stats.mustSeeScheduled}/{stats.mustSeeTotal}
            </span>
            <span className="score-lbl">★ Must Sees</span>
          </div>
          <div className="score-tile roulette">
            <span className="score-val">
              {stats.rouletteScheduled}/{stats.rouletteTotal}
            </span>
            <span className="score-lbl">🎲 Roulette</span>
          </div>
          <div className="score-tile yes">
            <span className="score-val">
              {stats.interestedScheduled}/{stats.interestedTotal}
            </span>
            <span className="score-lbl">✓ Interested</span>
          </div>
          <div className="score-tile total">
            <span className="score-val">
              {stats.totalScheduled}
              {config.maxTotalTickets ? `/${config.maxTotalTickets}` : ""}
            </span>
            <span className="score-lbl">Tickets Used</span>
          </div>
        </div>

        {stats.hasPinConflicts && (
          <div className="feedback-msg err" role="alert" style={{ marginTop: 10 }}>
            Two or more <strong>pinned</strong> showings overlap (or violate your{" "}
            {config.bufferMinutes}m buffer). Click a highlighted red block to switch
            or unpin.
          </div>
        )}
      </div>

      <div className="unscheduled-section">
        <div className="unscheduled-header">
          <h3>Unscheduled Picks ({unscheduled.length})</h3>
        </div>

        {unscheduled.length === 0 ? (
          <div className="unscheduled-empty">
            Every eligible pick in your shortlist fits cleanly on the calendar!
          </div>
        ) : (
          <div className="unscheduled-list">
            {unscheduled.map((item) => {
              const bestEligible = item.eligibleSlots[0];
              const nextAnySlot = item.allSlots[0];
              return (
                <div
                  key={item.film.id}
                  className={`unsched-card status-${item.status}`}
                >
                  <div className="unsched-top">
                    <button
                      type="button"
                      className="unsched-title-btn"
                      onClick={() => onOpenInScreeningRoom(item.film.id)}
                      title="Open film in Screening Room"
                    >
                      <span>{STATUS_ICON[item.status]}</span> {item.film.name}
                    </button>
                    <span className={`reason-pill reason-${item.reason}`}>
                      {REASON_LABELS[item.reason]}
                    </span>
                  </div>

                  <div className="unsched-detail">
                    {item.reason === "conflict" && item.conflictWith.length > 0 && (
                      <>
                        Conflicts with{" "}
                        <strong>{item.conflictWith.join(", ")}</strong>
                      </>
                    )}
                    {item.reason === "ticket_limit" && (
                      <>
                        Fits your hours, but ticket/daily cap is full (
                        {item.eligibleSlots.length} eligible slot
                        {item.eligibleSlots.length === 1 ? "" : "s"}).
                      </>
                    )}
                    {item.reason === "outside_constraints" && nextAnySlot && (
                      <>
                        Next showing: {nextAnySlot.slot.dayLabel} ·{" "}
                        {nextAnySlot.slot.timeLabel}
                        {item.allSlots.length > 1
                          ? ` (+${item.allSlots.length - 1} more)`
                          : ""}
                      </>
                    )}
                    {item.reason === "no_screenings" && (
                      <>
                        {item.film.availableOnline
                          ? "Online screening only (no Boulder theater slot)."
                          : "No in-person Boulder showtimes listed."}
                      </>
                    )}
                    {item.reason === "excluded" && <>Manually removed from itinerary.</>}
                  </div>

                  <div className="unsched-actions">
                    {item.reason === "excluded" ? (
                      <button
                        type="button"
                        className="mini-action-btn"
                        onClick={() => onRestoreFilm(item.film.id)}
                      >
                        + Restore to Schedule
                      </button>
                    ) : bestEligible ? (
                      <button
                        type="button"
                        className="mini-action-btn primary"
                        onClick={() =>
                          onPinSlot(item.film.id, bestEligible.slotId)
                        }
                        title={`Pin ${item.film.name} at ${bestEligible.slot.dayLabel} ${bestEligible.slot.timeLabel}`}
                      >
                        📌 Pin {bestEligible.slot.dayLabel.replace(/,\s*Jan\s+/, " ")}{" "}
                        {bestEligible.slot.timeLabel}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};

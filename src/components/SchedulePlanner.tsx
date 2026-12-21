import React, { useMemo, useState } from "react";
import type { EnrichedFilm, FilmReview, PlannerConfig } from "../types/film.ts";
import type { DayFacet } from "../lib/filters.ts";
import {
  buildIcsFilename,
  formatItineraryText,
  generateScheduleIcs,
} from "../lib/icsExport.ts";
import { optimizeSchedule } from "../lib/scheduler.ts";
import { PlannerControls } from "./PlannerControls.tsx";
import { ScheduleCalendar } from "./ScheduleCalendar.tsx";
import { ScheduleSidebar } from "./ScheduleSidebar.tsx";

interface SchedulePlannerProps {
  films: EnrichedFilm[];
  reviews: Record<string, FilmReview>;
  availableDays: DayFacet[];
  config: PlannerConfig;
  onChangeConfig: (next: PlannerConfig) => void;
  onOpenFilmInScreeningRoom: (filmId: string) => void;
  onBackToScreeningRoom: () => void;
}

export const SchedulePlanner: React.FC<SchedulePlannerProps> = ({
  films,
  reviews,
  availableDays,
  config,
  onChangeConfig,
  onOpenFilmInScreeningRoom,
  onBackToScreeningRoom,
}) => {
  const [showAlternates, setShowAlternates] = useState(false);
  const [inspectedFilmId, setInspectedFilmId] = useState<string | null>(null);
  const [editingDay, setEditingDay] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const allFilmsById = useMemo(
    () => new Map(films.map((f) => [f.id, f])),
    [films],
  );

  const result = useMemo(
    () => optimizeSchedule(films, reviews, config),
    [films, reviews, config],
  );

  const selectedDayFacets = useMemo(() => {
    const selectedSet = new Set(config.selectedDays);
    return availableDays.filter((d) => selectedSet.has(d.date));
  }, [availableDays, config.selectedDays]);

  const handlePinSlot = (filmId: string, slotId: string) => {
    onChangeConfig({
      ...config,
      excludedFilmIds: config.excludedFilmIds.filter((id) => id !== filmId),
      pinnedSlots: {
        ...config.pinnedSlots,
        [filmId]: slotId,
      },
    });
  };

  const handleUnpinFilm = (filmId: string) => {
    const nextPinned = { ...config.pinnedSlots };
    delete nextPinned[filmId];
    onChangeConfig({
      ...config,
      pinnedSlots: nextPinned,
    });
  };

  const handleExcludeFilm = (filmId: string) => {
    const nextPinned = { ...config.pinnedSlots };
    delete nextPinned[filmId];
    onChangeConfig({
      ...config,
      pinnedSlots: nextPinned,
      excludedFilmIds: Array.from(new Set([...config.excludedFilmIds, filmId])),
    });
  };

  const handleRestoreFilm = (filmId: string) => {
    onChangeConfig({
      ...config,
      excludedFilmIds: config.excludedFilmIds.filter((id) => id !== filmId),
    });
  };

  const handleExportIcs = () => {
    const ics = generateScheduleIcs(result.scheduled, reviews);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = buildIcsFilename();
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyItinerary = async () => {
    const text = formatItineraryText(result.scheduled, reviews);
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback("Copied!");
    } catch {
      setCopyFeedback("Clipboard blocked");
    }
    window.setTimeout(() => setCopyFeedback(null), 2200);
  };

  if (result.stats.totalShortlisted === 0) {
    return (
      <main className="stage-main">
        <div className="empty-stage">
          <h2>📅 Your Schedule Planner is Ready</h2>
          <p>
            Flag films as <strong>★ Must See</strong>,{" "}
            <strong>✓ Interested</strong>, or lock{" "}
            <strong>🎲 Blind Roulette</strong> picks in the Screening Room first —
            then come back here to auto-build your optimal conflict-free Boulder
            itinerary.
          </p>
          <button
            type="button"
            className="nav-btn primary"
            onClick={onBackToScreeningRoom}
          >
            Back to Screening Room
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="planner-shell">
      <PlannerControls
        config={config}
        availableDays={availableDays}
        stats={result.stats}
        showAlternates={showAlternates}
        onToggleAlternates={setShowAlternates}
        onChangeConfig={onChangeConfig}
        onExportIcs={handleExportIcs}
        onCopyItinerary={handleCopyItinerary}
        copyFeedback={copyFeedback}
        editingDay={editingDay}
        onEditDay={setEditingDay}
      />

      <div className="planner-workspace">
        <ScheduleCalendar
          config={config}
          selectedDayFacets={selectedDayFacets}
          scheduled={result.scheduled}
          alternateSlotsByFilm={result.alternateSlotsByFilm}
          allFilmsById={allFilmsById}
          reviews={reviews}
          showAlternates={showAlternates}
          inspectedFilmId={inspectedFilmId}
          onInspectFilm={setInspectedFilmId}
          onEditDay={setEditingDay}
          onPinSlot={handlePinSlot}
          onUnpinFilm={handleUnpinFilm}
          onExcludeFilm={handleExcludeFilm}
          onOpenInScreeningRoom={onOpenFilmInScreeningRoom}
        />

        <ScheduleSidebar
          config={config}
          stats={result.stats}
          unscheduled={result.unscheduled}
          onPinSlot={handlePinSlot}
          onRestoreFilm={handleRestoreFilm}
          onOpenInScreeningRoom={onOpenFilmInScreeningRoom}
        />
      </div>
    </main>
  );
};

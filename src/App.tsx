import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  EnrichedFilm,
  EnrichedProgram,
  FilmReview,
  PlannerConfig,
  ReviewStatus,
  SessionSnapshot,
} from "./types/film.ts";
import {
  DEFAULT_FILTERS,
  SCHEDULE_LABELS,
  extractFilterFacets,
  filterAndSortFilms,
  type FilterState,
} from "./lib/filters.ts";
import {
  createDefaultPlannerConfig,
  normalizePlannerConfig,
} from "./lib/scheduler.ts";
import { mergeReviews } from "./lib/sessionFile.ts";
import { decodeShareHash } from "./lib/shareLink.ts";
import { loadLocalSession, saveLocalSession } from "./lib/storage.ts";
import { TopBar, type ReviewCounts, type ViewMode } from "./components/TopBar.tsx";
import { ScreeningStage } from "./components/ScreeningStage.tsx";
import type { ActiveVideoMode } from "./components/MediaPlayer.tsx";
import { TriageBar } from "./components/TriageBar.tsx";
import { QueueDrawer } from "./components/QueueDrawer.tsx";
import { RouletteModal } from "./components/RouletteModal.tsx";
import { SessionModal } from "./components/SessionModal.tsx";
import { SchedulePlanner } from "./components/SchedulePlanner.tsx";

interface UndoEntry {
  reviews: Record<string, FilmReview>;
  currentFilmId: string | null;
  label: string;
}

interface AppProps {
  initialProgram?: EnrichedProgram;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export const App: React.FC<AppProps> = ({ initialProgram }) => {
  const [program, setProgram] = useState<EnrichedProgram | null>(
    initialProgram ?? null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Record<string, FilmReview>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [currentFilmId, setCurrentFilmId] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [viewMode, setViewMode] = useState<ViewMode>("screening");
  const [plannerConfig, setPlannerConfig] = useState<PlannerConfig>(() =>
    createDefaultPlannerConfig([]),
  );
  const [activeVideo, setActiveVideo] = useState<ActiveVideoMode>("none");

  const [queueOpen, setQueueOpen] = useState(false);
  const [rouletteOpen, setRouletteOpen] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);

  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [undoMessage, setUndoMessage] = useState<string | null>(null);
  const [sharedImport, setSharedImport] = useState<Record<
    string,
    FilmReview
  > | null>(null);

  const hydratedRef = useRef(false);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const hydrateFromProgram = useCallback((loaded: EnrichedProgram) => {
    const validIds = new Set(loaded.films.map((f) => f.id));
    const availableDays = extractFilterFacets(loaded.films).days.map(
      (d) => d.date,
    );
    const local = loadLocalSession(validIds);
    setReviews(local.reviews);
    setCurrentFilmId(local.currentFilmId ?? loaded.films[0]?.id ?? null);
    setPlannerConfig(
      local.planner
        ? normalizePlannerConfig(local.planner, availableDays, validIds)
        : createDefaultPlannerConfig(availableDays),
    );
    hydratedRef.current = true;

    const incoming = decodeShareHash(window.location.hash, validIds);
    if (incoming) {
      setSharedImport(incoming);
    }
  }, []);

  useEffect(() => {
    if (initialProgram) {
      hydrateFromProgram(initialProgram);
      return;
    }

    let cancelled = false;
    const dataUrl = `${import.meta.env.BASE_URL}data/films.json`;
    fetch(dataUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load catalog (${res.status})`);
        return res.json() as Promise<EnrichedProgram>;
      })
      .then((data) => {
        if (cancelled) return;
        setProgram(data);
        hydrateFromProgram(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : "Could not load Sundance catalog.",
        );
      });

    return () => {
      cancelled = true;
    };
  }, [initialProgram, hydrateFromProgram]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveLocalSession({
      version: 1,
      exportedAt: new Date().toISOString(),
      currentFilmId,
      reviews,
      planner: plannerConfig,
    });
  }, [reviews, currentFilmId, plannerConfig]);

  const allFilms = program?.films ?? [];
  const facets = useMemo(() => extractFilterFacets(allFilms), [allFilms]);

  const queueFilms = useMemo(
    () => filterAndSortFilms(allFilms, reviews, filters),
    [allFilms, reviews, filters],
  );

  const currentIndex = useMemo(() => {
    if (queueFilms.length === 0) return -1;
    const found = queueFilms.findIndex((f) => f.id === currentFilmId);
    return found === -1 ? 0 : found;
  }, [queueFilms, currentFilmId]);

  const currentFilm: EnrichedFilm | null =
    currentIndex >= 0 ? queueFilms[currentIndex] : null;

  useEffect(() => {
    setActiveVideo("none");
    if (
      typeof window !== "undefined" &&
      window.innerWidth <= 767 &&
      window.scrollY > 40 &&
      typeof window.scrollTo === "function"
    ) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [currentFilm?.id]);

  const counts = useMemo<ReviewCounts>(() => {
    const c: ReviewCounts = { mustSee: 0, interested: 0, roulette: 0, pass: 0 };
    for (const rev of Object.values(reviews)) {
      if (rev.status === "must_see") c.mustSee++;
      else if (rev.status === "interested") c.interested++;
      else if (rev.status === "roulette") c.roulette++;
      else if (rev.status === "pass") c.pass++;
    }
    return c;
  }, [reviews]);

  const showUndoToast = useCallback((message: string) => {
    setUndoMessage(message);
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setUndoMessage(null);
    }, 5000);
  }, []);

  const pushUndo = useCallback(
    (label: string) => {
      setUndoStack((prev) => [
        ...prev.slice(-19),
        { reviews, currentFilmId: currentFilm?.id ?? currentFilmId, label },
      ]);
      showUndoToast(label);
    },
    [reviews, currentFilm?.id, currentFilmId, showUndoToast],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      const last = prev[prev.length - 1];
      if (!last) return prev;
      setReviews(last.reviews);
      setCurrentFilmId(last.currentFilmId);
      setUndoMessage(null);
      return prev.slice(0, -1);
    });
  }, []);

  const goPrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentFilmId(queueFilms[currentIndex - 1].id);
    }
  }, [currentIndex, queueFilms]);

  const goNext = useCallback(() => {
    if (currentIndex >= 0 && currentIndex < queueFilms.length - 1) {
      setCurrentFilmId(queueFilms[currentIndex + 1].id);
    }
  }, [currentIndex, queueFilms]);

  const handleVote = useCallback(
    (status: Exclude<ReviewStatus, "roulette">) => {
      if (!currentFilm) return;
      const existing = reviews[currentFilm.id];
      const noteValue =
        existing?.note ?? draftNotes[currentFilm.id]?.trim() ?? undefined;

      // Clicking the active status clears the vote without skipping forward
      if (existing?.status === status) {
        pushUndo(`Cleared vote on “${currentFilm.name}”`);
        setReviews((prev) => {
          const next = { ...prev };
          delete next[currentFilm.id];
          return next;
        });
        return;
      }

      const labelMap: Record<Exclude<ReviewStatus, "roulette">, string> = {
        must_see: "★ Must See",
        interested: "✓ Interested",
        pass: "✕ Pass",
      };
      pushUndo(`Marked “${currentFilm.name}” as ${labelMap[status]}`);

      setReviews((prev) => ({
        ...prev,
        [currentFilm.id]: {
          status,
          ...(noteValue ? { note: noteValue } : {}),
          updatedAt: new Date().toISOString(),
        },
      }));

      // Advance smoothly to next film in queue
      const nextFilm =
        queueFilms[currentIndex + 1] ?? queueFilms[currentIndex - 1] ?? null;
      if (nextFilm && nextFilm.id !== currentFilm.id) {
        setCurrentFilmId(nextFilm.id);
      }
    },
    [currentFilm, reviews, draftNotes, pushUndo, queueFilms, currentIndex],
  );

  const handleNoteChange = useCallback(
    (note: string) => {
      if (!currentFilm) return;
      setDraftNotes((prev) => ({ ...prev, [currentFilm.id]: note }));
      setReviews((prev) => {
        const existing = prev[currentFilm.id];
        if (!existing) return prev;
        return {
          ...prev,
          [currentFilm.id]: {
            ...existing,
            ...(note.trim() ? { note } : { note: undefined }),
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [currentFilm],
  );

  const handleLockRoulette = useCallback(
    (filmId: string) => {
      const film = allFilms.find((f) => f.id === filmId);
      if (!film) return;
      pushUndo(`Locked Blind Roulette pick “${film.name}”`);
      setReviews((prev) => ({
        ...prev,
        [filmId]: {
          status: "roulette",
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [allFilms, pushUndo],
  );

  const handleUnlockRoulette = useCallback(
    (filmId: string) => {
      const film = allFilms.find((f) => f.id === filmId);
      pushUndo(`Removed Blind Roulette pick${film ? ` “${film.name}”` : ""}`);
      setReviews((prev) => {
        const next = { ...prev };
        delete next[filmId];
        return next;
      });
    },
    [allFilms, pushUndo],
  );

  const handleImportSession = useCallback(
    (snapshot: SessionSnapshot, mode: "merge" | "replace") => {
      setReviews((prev) => mergeReviews(prev, snapshot.reviews, mode));
      if (snapshot.currentFilmId) {
        setCurrentFilmId(snapshot.currentFilmId);
      }
      if (snapshot.planner) {
        const availableDays = facets.days.map((d) => d.date);
        const validIds = new Set(allFilms.map((f) => f.id));
        setPlannerConfig(
          normalizePlannerConfig(snapshot.planner, availableDays, validIds),
        );
      }
    },
    [facets.days, allFilms],
  );

  const handleApplySharedImport = (mode: "merge" | "replace") => {
    if (!sharedImport) return;
    setReviews((prev) => mergeReviews(prev, sharedImport, mode));
    setSharedImport(null);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  };

  // Global keyboard shortcuts for effortless couch/TV control
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "Escape") {
        if (queueOpen) setQueueOpen(false);
        else if (rouletteOpen) setRouletteOpen(false);
        else if (sessionOpen) setSessionOpen(false);
        else if (activeVideo !== "none") setActiveVideo("none");
        else if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        return;
      }

      if (isEditableElement(e.target)) return;
      if (queueOpen || rouletteOpen || sessionOpen) return;

      const key = e.key.toLowerCase();

      if (key === "p") {
        e.preventDefault();
        setViewMode((m) => (m === "screening" ? "planner" : "screening"));
        return;
      }
      if (key === "r") {
        e.preventDefault();
        setRouletteOpen(true);
        return;
      }
      if (key === "s") {
        e.preventDefault();
        setSessionOpen(true);
        return;
      }

      // Screening Room triage/navigation shortcuts only active in Screening Room mode
      if (viewMode !== "screening") return;

      if (key === "1") {
        e.preventDefault();
        handleVote("must_see");
      } else if (key === "2") {
        e.preventDefault();
        handleVote("interested");
      } else if (key === "3") {
        e.preventDefault();
        handleVote("pass");
      } else if (e.key === "ArrowLeft" || key === "k") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight" || key === "j") {
        e.preventDefault();
        goNext();
      } else if (e.key === " ") {
        const defaultMode: ActiveVideoMode = currentFilm?.trailer
          ? "trailer"
          : currentFilm?.meetTheArtist
            ? "artist"
            : currentFilm?.directorVibeTrailer
              ? "vibe"
              : "none";
        if (defaultMode !== "none") {
          e.preventDefault();
          setActiveVideo((v) => (v === "none" ? defaultMode : "none"));
        }
      } else if (key === "n") {
        e.preventDefault();
        noteInputRef.current?.focus();
      } else if (key === "q") {
        e.preventDefault();
        setQueueOpen(true);
      } else if (key === "m" && facets.hasAnyMatinee) {
        e.preventDefault();
        setFilters((prev) => ({
          ...prev,
          schedule: prev.schedule === "matinee_pass" ? "all" : "matinee_pass",
        }));
      } else if (key === "z" && undoStack.length > 0) {
        e.preventDefault();
        handleUndo();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    queueOpen,
    rouletteOpen,
    sessionOpen,
    activeVideo,
    viewMode,
    currentFilm,
    handleVote,
    goPrev,
    goNext,
    handleUndo,
    undoStack.length,
    facets.hasAnyMatinee,
  ]);

  const activeFilterLabel = useMemo(() => {
    const parts: string[] = [];
    if (filters.status !== "all") parts.push(filters.status.replace("_", " "));
    if (filters.schedule !== "all") {
      parts.push(
        filters.schedule === "matinee_pass"
          ? "☀ Matinee Pass"
          : SCHEDULE_LABELS[filters.schedule],
      );
    }
    if (filters.day !== "all") {
      const dayMatch = facets.days.find((d) => d.date === filters.day);
      parts.push(dayMatch?.label ?? filters.day);
    }
    if (filters.section !== "all") parts.push(filters.section);
    if (filters.genre !== "all") parts.push(filters.genre);
    if (filters.category !== "all") parts.push(filters.category.replace("_", " "));
    if (filters.hasTrailerOnly) parts.push("trailers");
    if (filters.search.trim()) parts.push(`“${filters.search.trim()}”`);
    return parts.length > 0 ? `Filtered: ${parts.join(" · ")}` : null;
  }, [filters, facets.days]);

  // Separate real saved votes from unvoted draft notes
  const savedReview = currentFilm ? reviews[currentFilm.id] : undefined;
  const displayReviewForBar: FilmReview | undefined = currentFilm
    ? savedReview
      ? { ...savedReview, note: savedReview.note ?? draftNotes[currentFilm.id] ?? "" }
      : draftNotes[currentFilm.id]
        ? ({ status: "" as ReviewStatus, note: draftNotes[currentFilm.id], updatedAt: "" } as FilmReview)
        : undefined
    : undefined;

  const handleStageTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (
      target &&
      (isEditableElement(target) ||
        target.closest(".cast-strip, iframe, video"))
    ) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleStageTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  if (loadError) {
    return (
      <div className="app-shell">
        <main className="stage-main">
          <div className="empty-stage">
            <h2>Could not load Sundance 2027 catalog</h2>
            <p>{loadError}</p>
          </div>
        </main>
      </div>
    );
  }

  if (!program) {
    return (
      <div className="app-shell">
        <main className="stage-main">
          <div className="empty-stage">
            <h2>✦ Sungaze</h2>
            <p>Loading the Sundance 2027 Boulder program…</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {sharedImport && (
        <div className="shared-banner" role="region" aria-label="Shared shortlist">
          <span>
            <strong>Shared shortlist detected</strong> ({Object.keys(sharedImport).length}{" "}
            film picks) — merge into your watch party or replace current selections?
          </span>
          <div className="shared-banner-actions">
            <button
              type="button"
              className="nav-btn primary"
              onClick={() => handleApplySharedImport("merge")}
            >
              Merge Picks
            </button>
            <button
              type="button"
              className="nav-btn"
              onClick={() => handleApplySharedImport("replace")}
            >
              Replace Mine
            </button>
            <button
              type="button"
              className="nav-btn"
              onClick={() => {
                setSharedImport(null);
                window.history.replaceState(
                  null,
                  "",
                  window.location.pathname + window.location.search,
                );
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <TopBar
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        positionIndex={currentIndex}
        totalInQueue={queueFilms.length}
        totalCatalog={allFilms.length}
        counts={counts}
        activeFilterLabel={activeFilterLabel}
        hasAnyMatinee={facets.hasAnyMatinee}
        matineeActive={filters.schedule === "matinee_pass"}
        onToggleMatinee={() =>
          setFilters((prev) => ({
            ...prev,
            schedule: prev.schedule === "matinee_pass" ? "all" : "matinee_pass",
          }))
        }
        onOpenQueue={() => setQueueOpen(true)}
        onOpenRoulette={() => setRouletteOpen(true)}
        onOpenSession={() => setSessionOpen(true)}
      />

      {viewMode === "planner" ? (
        <SchedulePlanner
          films={allFilms}
          reviews={reviews}
          availableDays={facets.days}
          config={plannerConfig}
          onChangeConfig={setPlannerConfig}
          onOpenFilmInScreeningRoom={(filmId) => {
            setFilters(DEFAULT_FILTERS);
            setCurrentFilmId(filmId);
            setViewMode("screening");
          }}
          onBackToScreeningRoom={() => setViewMode("screening")}
        />
      ) : (
        <>
          <main
            className="stage-main"
            onTouchStart={handleStageTouchStart}
            onTouchEnd={handleStageTouchEnd}
          >
            {currentFilm ? (
              <div className="stage-column">
                <div className="mobile-stage-nav" aria-label="Film navigation">
                  <button
                    type="button"
                    className="mobile-nav-step"
                    onClick={goPrev}
                    disabled={currentIndex <= 0}
                    aria-label="Previous film in queue"
                  >
                    ‹ Prev
                  </button>
                  <button
                    type="button"
                    className="mobile-nav-counter"
                    onClick={() => setQueueOpen(true)}
                    title="Open queue & filters"
                  >
                    <span className="mobile-nav-pos">
                      {currentIndex + 1} / {queueFilms.length}
                    </span>
                    {activeFilterLabel && (
                      <span className="mobile-nav-filter">
                        {activeFilterLabel.replace(/^Filtered:\s*/, "")}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    className="mobile-nav-step"
                    onClick={goNext}
                    disabled={
                      currentIndex < 0 || currentIndex >= queueFilms.length - 1
                    }
                    aria-label="Next film in queue"
                  >
                    Next ›
                  </button>
                </div>

                <ScreeningStage
                  film={currentFilm}
                  review={savedReview}
                  activeVideo={activeVideo}
                  onSelectVideo={setActiveVideo}
                />
              </div>
            ) : (
              <div className="empty-stage">
                <h2>No films in this view</h2>
                <p>
                  You&apos;ve reached the end of this filter, or no titles match your
                  current criteria.
                </p>
                <button
                  type="button"
                  className="nav-btn primary"
                  onClick={() => setFilters(DEFAULT_FILTERS)}
                >
                  Show All {allFilms.length} Films
                </button>
              </div>
            )}
          </main>

          <TriageBar
            currentFilmId={currentFilm?.id ?? null}
            currentReview={displayReviewForBar}
            canPrev={currentIndex > 0}
            canNext={currentIndex >= 0 && currentIndex < queueFilms.length - 1}
            disabled={!currentFilm}
            noteInputRef={noteInputRef}
            onVote={handleVote}
            onNoteChange={handleNoteChange}
            onPrev={goPrev}
            onNext={goNext}
            undoMessage={undoMessage}
            onUndo={handleUndo}
          />
        </>
      )}

      <QueueDrawer
        open={queueOpen}
        films={queueFilms}
        allCount={allFilms.length}
        reviews={reviews}
        currentFilmId={currentFilm?.id ?? null}
        filters={filters}
        facets={facets}
        onChangeFilters={setFilters}
        onResetFilters={() => setFilters(DEFAULT_FILTERS)}
        onSelectFilm={(id) => {
          setCurrentFilmId(id);
          setViewMode("screening");
        }}
        onClose={() => setQueueOpen(false)}
      />

      <RouletteModal
        open={rouletteOpen}
        films={allFilms}
        reviews={reviews}
        hasAnyMatinee={facets.hasAnyMatinee}
        defaultMatineeOnly={
          viewMode === "planner"
            ? plannerConfig.matineePassOnly
            : filters.schedule === "matinee_pass"
        }
        onLockPick={handleLockRoulette}
        onUnlockPick={handleUnlockRoulette}
        onClose={() => setRouletteOpen(false)}
      />

      <SessionModal
        open={sessionOpen}
        films={allFilms}
        reviews={reviews}
        currentFilmId={currentFilm?.id ?? null}
        plannerConfig={plannerConfig}
        onImportSession={handleImportSession}
        onClearAll={() => {
          setReviews({});
          setDraftNotes({});
          setUndoStack([]);
          setPlannerConfig(
            createDefaultPlannerConfig(facets.days.map((d) => d.date)),
          );
          setCurrentFilmId(allFilms[0]?.id ?? null);
        }}
        onClose={() => setSessionOpen(false)}
      />
    </div>
  );
};

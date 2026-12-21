import type {
  FilmReview,
  PlannerConfig,
  ReviewStatus,
  SessionSnapshot,
} from "../types/film.ts";
import { normalizePlannerConfig } from "./scheduler.ts";

export const STORAGE_KEY = "sungaze:sundance-2027:v1";

const VALID_STATUSES = new Set<ReviewStatus>([
  "must_see",
  "interested",
  "pass",
  "roulette",
]);

export function isValidStatus(value: unknown): value is ReviewStatus {
  return typeof value === "string" && VALID_STATUSES.has(value as ReviewStatus);
}

export function createEmptySnapshot(): SessionSnapshot {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    currentFilmId: null,
    reviews: {},
  };
}

export function loadLocalSession(validIds?: Set<string>): SessionSnapshot {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptySnapshot();
    const parsed = JSON.parse(raw) as Partial<SessionSnapshot>;
    if (parsed.version !== 1 || !parsed.reviews || typeof parsed.reviews !== "object") {
      return createEmptySnapshot();
    }

    const reviews: Record<string, FilmReview> = {};
    for (const [id, entry] of Object.entries(parsed.reviews)) {
      if (validIds && !validIds.has(id)) continue;
      if (!entry || typeof entry !== "object" || !isValidStatus(entry.status)) continue;
      const note =
        typeof entry.note === "string" && entry.note.trim().length > 0
          ? entry.note
          : undefined;
      reviews[id] = {
        status: entry.status,
        ...(note ? { note } : {}),
        updatedAt:
          typeof entry.updatedAt === "string" && entry.updatedAt
            ? entry.updatedAt
            : new Date().toISOString(),
      };
    }

    const currentFilmId =
      typeof parsed.currentFilmId === "string" &&
      (!validIds || validIds.has(parsed.currentFilmId))
        ? parsed.currentFilmId
        : null;

    const planner: PlannerConfig | undefined = parsed.planner
      ? normalizePlannerConfig(parsed.planner, [], validIds)
      : undefined;

    return {
      version: 1,
      exportedAt:
        typeof parsed.exportedAt === "string"
          ? parsed.exportedAt
          : new Date().toISOString(),
      currentFilmId,
      reviews,
      ...(planner ? { planner } : {}),
    };
  } catch {
    return createEmptySnapshot();
  }
}

export function saveLocalSession(snapshot: SessionSnapshot): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or private-browsing failures
  }
}

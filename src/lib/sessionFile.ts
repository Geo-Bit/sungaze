import type { FilmReview, PlannerConfig, SessionSnapshot } from "../types/film.ts";
import { normalizePlannerConfig } from "./scheduler.ts";
import { isValidStatus } from "./storage.ts";

export type ParseSessionResult =
  | { ok: true; snapshot: SessionSnapshot; ignoredCount: number }
  | { ok: false; error: string };

export function buildExportFilename(date: Date = new Date()): string {
  const isoDay = date.toISOString().slice(0, 10);
  return `sungaze-2027-${isoDay}.json`;
}

export function serializeSessionFile(
  reviews: Record<string, FilmReview>,
  currentFilmId: string | null,
  planner?: PlannerConfig,
): string {
  const snapshot: SessionSnapshot = {
    version: 1,
    exportedAt: new Date().toISOString(),
    currentFilmId,
    reviews,
    ...(planner ? { planner } : {}),
  };
  return `${JSON.stringify(snapshot, null, 2)}\n`;
}

export function parseSessionFile(
  rawText: string,
  validFilmIds: Set<string>,
): ParseSessionResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Session file must be a JSON object." };
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== 1) {
    return {
      ok: false,
      error: `Unsupported session version (${String(record.version)}). Expected version 1.`,
    };
  }

  if (!record.reviews || typeof record.reviews !== "object" || Array.isArray(record.reviews)) {
    return { ok: false, error: "Session file is missing a valid 'reviews' map." };
  }

  const reviews: Record<string, FilmReview> = {};
  let ignoredCount = 0;

  for (const [filmId, value] of Object.entries(record.reviews as Record<string, unknown>)) {
    if (!validFilmIds.has(filmId)) {
      ignoredCount++;
      continue;
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, error: `Invalid review entry for film '${filmId}'.` };
    }
    const entry = value as Record<string, unknown>;
    if (!isValidStatus(entry.status)) {
      return {
        ok: false,
        error: `Invalid status '${String(entry.status)}' for film '${filmId}'.`,
      };
    }
    if (entry.note !== undefined && typeof entry.note !== "string") {
      return {
        ok: false,
        error: `Invalid note for film '${filmId}' — expected a string.`,
      };
    }

    const trimmedNote = typeof entry.note === "string" ? entry.note.trim() : "";
    reviews[filmId] = {
      status: entry.status,
      ...(trimmedNote ? { note: trimmedNote } : {}),
      updatedAt:
        typeof entry.updatedAt === "string" && entry.updatedAt
          ? entry.updatedAt
          : new Date().toISOString(),
    };
  }

  const rawCursor = record.currentFilmId;
  const currentFilmId =
    typeof rawCursor === "string" && validFilmIds.has(rawCursor) ? rawCursor : null;

  const planner =
    record.planner && typeof record.planner === "object"
      ? normalizePlannerConfig(record.planner, [], validFilmIds)
      : undefined;

  return {
    ok: true,
    ignoredCount,
    snapshot: {
      version: 1,
      exportedAt:
        typeof record.exportedAt === "string"
          ? record.exportedAt
          : new Date().toISOString(),
      currentFilmId,
      reviews,
      ...(planner ? { planner } : {}),
    },
  };
}

export function mergeReviews(
  current: Record<string, FilmReview>,
  incoming: Record<string, FilmReview>,
  mode: "replace" | "merge",
): Record<string, FilmReview> {
  if (mode === "replace") {
    return { ...incoming };
  }

  const merged: Record<string, FilmReview> = { ...current };
  for (const [id, next] of Object.entries(incoming)) {
    const existing = merged[id];
    if (!existing) {
      merged[id] = next;
      continue;
    }
    const existingTs = Date.parse(existing.updatedAt) || 0;
    const incomingTs = Date.parse(next.updatedAt) || 0;
    if (incomingTs >= existingTs) {
      merged[id] = next;
    }
  }
  return merged;
}

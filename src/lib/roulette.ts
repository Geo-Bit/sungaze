import type { EnrichedFilm, FilmReview } from "../types/film.ts";

export function getRoulettePool(
  films: EnrichedFilm[],
  reviews: Record<string, FilmReview>,
  includeNonFeatures = false,
  matineePassOnly = false,
): EnrichedFilm[] {
  return films.filter((film) => {
    if (reviews[film.id]) return false;
    if (!includeNonFeatures && film.category !== "feature") return false;
    if (matineePassOnly && !film.hasMatinee) return false;
    return true;
  });
}

export function pickRandomFilm(
  pool: EnrichedFilm[],
  excludeId: string | null = null,
  rng: () => number = Math.random,
): EnrichedFilm | null {
  if (pool.length === 0) return null;
  const candidates =
    pool.length > 1 && excludeId
      ? pool.filter((film) => film.id !== excludeId)
      : pool;
  const idx = Math.floor(rng() * candidates.length);
  return candidates[Math.min(idx, candidates.length - 1)] ?? null;
}

import type {
  EnrichedFilm,
  FilmCategory,
  PriorityBreakdown,
} from "../../src/types/film.ts";

export type UnrankedFilm = Omit<
  EnrichedFilm,
  "priorityScore" | "priorityRank" | "priorityBreakdown"
>;

export interface RankingSignals {
  tmdbPopularity?: number;
  castProminence?: number;
}

const SECTION_SCORES: Record<string, number> = {
  Premieres: 45,
  "U.S. Dramatic Competition": 40,
  "World Cinema Dramatic Competition": 40,
  "U.S. Documentary Competition": 36,
  "World Cinema Documentary Competition": 36,
  Spotlight: 34,
  Midnight: 32,
  NEXT: 30,
  "Special Screenings": 24,
  "Family Matinee": 24,
  Legacy: 20,
  Episodic: 14,
  "Short Film Program": 10,
  "New Frontier": 8,
};

const CATEGORY_ORDER: Record<FilmCategory, number> = {
  feature: 0,
  episodic: 1,
  shorts: 2,
  new_frontier: 3,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getSectionBaseScore(sections: string[]): number {
  if (!sections.length) return 8;
  let best = 12;
  for (const sec of sections) {
    const score = SECTION_SCORES[sec];
    if (score !== undefined && score > best) {
      best = score;
    }
  }
  const multiBonus = sections.length > 1 ? 2 : 0;
  return clamp(best + multiBonus, 0, 45);
}

export function scoreFilm(
  film: UnrankedFilm,
  signals: RankingSignals = {},
): { score: number; breakdown: PriorityBreakdown } {
  const section = getSectionBaseScore(film.sections);

  const prevWorkCount = film.directors.reduce(
    (sum, d) => sum + d.previousWorks.length,
    0,
  );
  const maxDirectorPop = film.directors.reduce(
    (max, d) => Math.max(max, d.popularity ?? 0),
    0,
  );
  const directorWorkPts = Math.min(9, prevWorkCount * 3);
  const directorPopPts = Math.min(7, Math.round(Math.log1p(maxDirectorPop) * 2.1));

  const castCountPts = Math.min(6, film.cast.length * 1.5);
  const castPopPts = Math.min(
    8,
    Math.round(Math.log1p(signals.castProminence ?? 0) * 2.4),
  );
  const pedigree = clamp(
    Math.round(directorWorkPts + directorPopPts + castCountPts + castPopPts),
    0,
    30,
  );

  const featureBonus = film.category === "feature" ? 6 : 0;
  const popPts = Math.min(
    9,
    Math.round(Math.log1p(signals.tmdbPopularity ?? 0) * 2.5),
  );
  const buzz = clamp(featureBonus + popPts, 0, 15);

  const trailerPts = film.trailer
    ? 7
    : film.meetTheArtist || film.directorVibeTrailer
      ? 3
      : 0;
  const stillPts = film.stillImage ? 3 : 0;
  const readiness = clamp(trailerPts + stillPts, 0, 10);

  const total = clamp(section + pedigree + buzz + readiness, 0, 100);
  return {
    score: total,
    breakdown: {
      section,
      pedigree,
      buzz,
      readiness,
    },
  };
}

export function rankFilms(
  items: Array<{ film: UnrankedFilm; signals?: RankingSignals }>,
): EnrichedFilm[] {
  const scored = items.map(({ film, signals }) => {
    const { score, breakdown } = scoreFilm(film, signals);
    return {
      ...film,
      priorityScore: score,
      priorityBreakdown: breakdown,
      priorityRank: 0,
    };
  });

  scored.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) {
      return b.priorityScore - a.priorityScore;
    }
    if (CATEGORY_ORDER[a.category] !== CATEGORY_ORDER[b.category]) {
      return CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category];
    }
    return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
  });

  return scored.map((film, idx) => ({
    ...film,
    priorityRank: idx + 1,
  }));
}

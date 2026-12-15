import type {
  EnrichedFilm,
  FilmCategory,
  FilmReview,
  ReviewStatus,
} from "../types/film.ts";

export type StatusFilter = "unreviewed" | "all" | "shortlist" | ReviewStatus;
export type SortMode = "priority" | "section" | "runtime_asc" | "title_asc";

export interface FilterState {
  status: StatusFilter;
  section: string;
  genre: string;
  category: "all" | FilmCategory;
  hasTrailerOnly: boolean;
  matineeOnly: boolean;
  search: string;
  sort: SortMode;
}

export const DEFAULT_FILTERS: FilterState = {
  status: "all",
  section: "all",
  genre: "all",
  category: "all",
  hasTrailerOnly: false,
  matineeOnly: false,
  search: "",
  sort: "priority",
};

const SECTION_TIER_ORDER = [
  "Premieres",
  "U.S. Dramatic Competition",
  "World Cinema Dramatic Competition",
  "U.S. Documentary Competition",
  "World Cinema Documentary Competition",
  "Spotlight",
  "Midnight",
  "NEXT",
  "Special Screenings",
  "Family Matinee",
  "Legacy",
  "Episodic",
  "Short Film Program",
  "New Frontier",
];

function getSectionTierIndex(sections: string[]): number {
  let best = SECTION_TIER_ORDER.length;
  for (const s of sections) {
    const idx = SECTION_TIER_ORDER.indexOf(s);
    if (idx !== -1 && idx < best) best = idx;
  }
  return best;
}

export function extractFilterFacets(films: EnrichedFilm[]): {
  sections: string[];
  genres: string[];
  hasAnyMatinee: boolean;
} {
  const sectionSet = new Set<string>();
  const genreSet = new Set<string>();
  let hasAnyMatinee = false;

  for (const film of films) {
    for (const s of film.sections) sectionSet.add(s);
    for (const g of film.genres) genreSet.add(g);
    if (film.hasMatinee) hasAnyMatinee = true;
  }

  const sections = Array.from(sectionSet).sort((a, b) => {
    const ia = SECTION_TIER_ORDER.indexOf(a);
    const ib = SECTION_TIER_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  const genres = Array.from(genreSet).sort((a, b) => a.localeCompare(b));

  return { sections, genres, hasAnyMatinee };
}

export function filterAndSortFilms(
  films: EnrichedFilm[],
  reviews: Record<string, FilmReview>,
  filters: FilterState,
): EnrichedFilm[] {
  const query = filters.search.trim().toLowerCase();

  const filtered = films.filter((film) => {
    const review = reviews[film.id];

    if (filters.status === "unreviewed" && review) return false;
    if (
      filters.status === "shortlist" &&
      (!review || review.status === "pass")
    ) {
      return false;
    }
    if (
      filters.status !== "all" &&
      filters.status !== "unreviewed" &&
      filters.status !== "shortlist" &&
      review?.status !== filters.status
    ) {
      return false;
    }

    if (filters.section !== "all" && !film.sections.includes(filters.section)) {
      return false;
    }
    if (filters.genre !== "all" && !film.genres.includes(filters.genre)) {
      return false;
    }
    if (filters.category !== "all" && film.category !== filters.category) {
      return false;
    }
    if (filters.hasTrailerOnly && !film.trailer) {
      return false;
    }
    if (filters.matineeOnly && !film.hasMatinee) {
      return false;
    }

    if (query) {
      const isMaskedRoulette = review?.status === "roulette";
      const searchable = isMaskedRoulette
        ? `${film.name} ${film.sections.join(" ")}`.toLowerCase()
        : [
            film.name,
            film.sections.join(" "),
            film.genres.join(" "),
            film.directors.map((d) => d.name).join(" "),
            film.cast.join(" "),
            review?.note ?? "",
          ]
            .join(" ")
            .toLowerCase();
      if (!searchable.includes(query)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sort) {
      case "section": {
        const sa = getSectionTierIndex(a.sections);
        const sb = getSectionTierIndex(b.sections);
        if (sa !== sb) return sa - sb;
        return a.priorityRank - b.priorityRank;
      }
      case "runtime_asc": {
        const ra = a.runtime || 999;
        const rb = b.runtime || 999;
        if (ra !== rb) return ra - rb;
        return a.priorityRank - b.priorityRank;
      }
      case "title_asc":
        return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
      case "priority":
      default:
        return a.priorityRank - b.priorityRank;
    }
  });

  return sorted;
}

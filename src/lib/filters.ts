import type {
  EnrichedFilm,
  FilmCategory,
  FilmReview,
  ReviewStatus,
  ScreeningSlot,
} from "../types/film.ts";

export type StatusFilter = "unreviewed" | "all" | "shortlist" | ReviewStatus;
export type SortMode = "priority" | "section" | "runtime_asc" | "title_asc";
export type ScheduleFilter =
  | "all"
  | "matinee_pass"
  | "morning"
  | "afternoon"
  | "evening"
  | "online";

export interface DayFacet {
  date: string;
  label: string;
  isMatineeWindow: boolean;
}

export interface FilterFacets {
  sections: string[];
  genres: string[];
  days: DayFacet[];
  hasAnyMatinee: boolean;
  hasAnySchedule: boolean;
  hasAnyOnline: boolean;
}

export interface FilterState {
  status: StatusFilter;
  section: string;
  genre: string;
  category: "all" | FilmCategory;
  schedule: ScheduleFilter;
  day: string;
  hasTrailerOnly: boolean;
  search: string;
  sort: SortMode;
}

export const DEFAULT_FILTERS: FilterState = {
  status: "all",
  section: "all",
  genre: "all",
  category: "all",
  schedule: "all",
  day: "all",
  hasTrailerOnly: false,
  search: "",
  sort: "priority",
};

export const SCHEDULE_LABELS: Record<ScheduleFilter, string> = {
  all: "All Schedules",
  matinee_pass: "Matinee Pass (Jan 25–29, <5 PM)",
  morning: "Morning (Before 12 PM)",
  afternoon: "Afternoon (12–5 PM)",
  evening: "Evening (5 PM+)",
  online: "Available Online",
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

export function slotMatchesTimeWindow(
  slot: ScreeningSlot,
  schedule: ScheduleFilter,
): boolean {
  switch (schedule) {
    case "matinee_pass":
      return slot.isMatineePass;
    case "morning":
      return slot.hour < 12;
    case "afternoon":
      return slot.hour >= 12 && slot.hour < 17;
    case "evening":
      return slot.hour >= 17;
    case "all":
    case "online":
    default:
      return true;
  }
}

export function filmMatchesSchedule(
  film: EnrichedFilm,
  schedule: ScheduleFilter,
  day: string,
): boolean {
  if (schedule === "online") {
    if (!film.availableOnline) return false;
    if (day === "all") return true;
    return (film.screeningSlots ?? []).some((slot) => slot.date === day);
  }

  const slots = film.screeningSlots ?? [];

  if (day !== "all") {
    // Require the SAME screening slot to satisfy both the selected day and time window
    return slots.some(
      (slot) => slot.date === day && slotMatchesTimeWindow(slot, schedule),
    );
  }

  if (schedule === "all") return true;
  if (schedule === "matinee_pass") {
    return slots.length > 0
      ? slots.some((slot) => slot.isMatineePass)
      : Boolean(film.hasMatinee);
  }

  return slots.some((slot) => slotMatchesTimeWindow(slot, schedule));
}

export function extractFilterFacets(films: EnrichedFilm[]): FilterFacets {
  const sectionSet = new Set<string>();
  const genreSet = new Set<string>();
  const dayMap = new Map<string, DayFacet>();
  let hasAnyMatinee = false;
  let hasAnySchedule = false;
  let hasAnyOnline = false;

  for (const film of films) {
    for (const s of film.sections) sectionSet.add(s);
    for (const g of film.genres) genreSet.add(g);
    if (film.hasMatinee) hasAnyMatinee = true;
    if (film.availableOnline) hasAnyOnline = true;
    for (const slot of film.screeningSlots ?? []) {
      hasAnySchedule = true;
      if (!dayMap.has(slot.date)) {
        dayMap.set(slot.date, {
          date: slot.date,
          label: slot.dayLabel,
          isMatineeWindow:
            slot.date >= "2027-01-25" && slot.date <= "2027-01-29",
        });
      }
    }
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
  const days = Array.from(dayMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  return {
    sections,
    genres,
    days,
    hasAnyMatinee,
    hasAnySchedule,
    hasAnyOnline,
  };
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
    if (!filmMatchesSchedule(film, filters.schedule, filters.day)) {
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

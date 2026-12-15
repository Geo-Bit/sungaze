import { describe, expect, it } from "vitest";
import type { EnrichedFilm, FilmReview } from "../src/types/film.ts";
import {
  DEFAULT_FILTERS,
  extractFilterFacets,
  filterAndSortFilms,
} from "../src/lib/filters.ts";

function makeFilm(overrides: Partial<EnrichedFilm>): EnrichedFilm {
  return {
    id: "id",
    name: "Untitled",
    url: "",
    sections: ["Premieres"],
    category: "feature",
    formats: ["Film", "Feature"],
    genres: ["Drama"],
    interests: [],
    accessibility: [],
    runtime: 100,
    country: "United States",
    language: "English",
    year: "2027",
    availableOnline: false,
    creatorRole: "Director",
    directors: [{ name: "Dir One", previousWorks: [] }],
    cast: ["Actor A"],
    castMembers: [{ name: "Actor A" }],
    additionalCast: [],
    keyCrew: [],
    shortDescription: "Desc",
    fullDescription: "Desc",
    stillImage: "",
    stillImages: [],
    trailer: null,
    directorVibeTrailer: null,
    meetTheArtist: null,
    priorityScore: 60,
    priorityRank: 1,
    priorityBreakdown: { section: 45, pedigree: 6, buzz: 6, readiness: 3 },
    ...overrides,
  };
}

describe("queue filtering and sorting", () => {
  const catalog: EnrichedFilm[] = [
    makeFilm({
      id: "1",
      name: "Zebra Premiere",
      sections: ["Premieres"],
      genres: ["Comedy"],
      runtime: 120,
      priorityScore: 70,
      priorityRank: 1,
      trailer: {
        url: "https://youtube.com/watch?v=12345678901",
        embedUrl: "https://www.youtube-nocookie.com/embed/12345678901?rel=0",
        provider: "youtube",
        source: "youtube",
      },
    }),
    makeFilm({
      id: "2",
      name: "Alpha Midnight",
      sections: ["Midnight"],
      genres: ["Horror"],
      runtime: 85,
      priorityScore: 55,
      priorityRank: 2,
      directors: [{ name: "Chloe Okuno", previousWorks: [] }],
      cast: ["Olivia Cooke"],
    }),
    makeFilm({
      id: "3",
      name: "Episodic Show",
      sections: ["Episodic"],
      category: "episodic",
      genres: ["Drama"],
      runtime: 40,
      priorityScore: 30,
      priorityRank: 3,
    }),
  ];

  const reviews: Record<string, FilmReview> = {
    "1": { status: "must_see", updatedAt: "2026-12-14T18:00:00.000Z" },
    "3": { status: "pass", updatedAt: "2026-12-14T18:01:00.000Z" },
  };

  it("filters unreviewed, shortlist, section, trailer, category, and search query", () => {
    expect(
      filterAndSortFilms(catalog, reviews, { ...DEFAULT_FILTERS, status: "unreviewed" }).map(
        (f) => f.id,
      ),
    ).toEqual(["2"]);

    expect(
      filterAndSortFilms(catalog, reviews, { ...DEFAULT_FILTERS, status: "shortlist" }).map(
        (f) => f.id,
      ),
    ).toEqual(["1"]);

    expect(
      filterAndSortFilms(catalog, reviews, {
        ...DEFAULT_FILTERS,
        status: "all",
        hasTrailerOnly: true,
      }).map((f) => f.id),
    ).toEqual(["1"]);

    expect(
      filterAndSortFilms(catalog, reviews, {
        ...DEFAULT_FILTERS,
        status: "all",
        search: "olivia cooke",
      }).map((f) => f.id),
    ).toEqual(["2"]);
  });

  it("sorts by runtime ascending and title A-Z", () => {
    expect(
      filterAndSortFilms(catalog, reviews, {
        ...DEFAULT_FILTERS,
        status: "all",
        sort: "runtime_asc",
      }).map((f) => f.id),
    ).toEqual(["3", "2", "1"]);

    expect(
      filterAndSortFilms(catalog, reviews, {
        ...DEFAULT_FILTERS,
        status: "all",
        sort: "title_asc",
      }).map((f) => f.id),
    ).toEqual(["2", "3", "1"]);
  });

  it("extracts sorted unique sections and genres", () => {
    const facets = extractFilterFacets(catalog);
    expect(facets.sections).toContain("Premieres");
    expect(facets.genres).toEqual(["Comedy", "Drama", "Horror"]);
    expect(facets.hasAnyMatinee).toBe(false);
  });
});

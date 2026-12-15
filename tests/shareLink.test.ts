import { describe, expect, it } from "vitest";
import type { EnrichedFilm, FilmReview } from "../src/types/film.ts";
import {
  decodeShareHash,
  encodeShareHash,
  formatShortlistText,
} from "../src/lib/shareLink.ts";

const films: EnrichedFilm[] = [
  {
    id: "f1",
    name: "Dennis",
    url: "https://festival.sundance.org/program/film/f1",
    sections: ["Premieres"],
    category: "feature",
    formats: ["Film", "Feature"],
    genres: ["Romance"],
    interests: [],
    accessibility: [],
    runtime: 117,
    country: "United Kingdom",
    language: "English",
    year: "2026",
    availableOnline: false,
    creatorRole: "Director",
    directors: [{ name: "Emily Mortimer", previousWorks: [] }],
    cast: ["Yura Borisov"],
    castMembers: [{ name: "Yura Borisov" }],
    additionalCast: [],
    keyCrew: [],
    shortDescription: "TOP SECRET ROMANCE PLOT",
    fullDescription: "TOP SECRET ROMANCE PLOT",
    stillImage: "",
    stillImages: [],
    trailer: null,
    directorVibeTrailer: null,
    meetTheArtist: null,
    priorityScore: 70,
    priorityRank: 1,
    priorityBreakdown: { section: 45, pedigree: 15, buzz: 7, readiness: 3 },
  },
  {
    id: "f2",
    name: "Mystery Wildcard",
    url: "https://festival.sundance.org/program/film/f2",
    sections: ["World Cinema Dramatic Competition"],
    category: "feature",
    formats: ["Film", "Feature"],
    genres: ["Drama"],
    interests: [],
    accessibility: [],
    runtime: 98,
    country: "France",
    language: "French",
    year: "2027",
    availableOnline: false,
    creatorRole: "Director",
    directors: [{ name: "Secret Director", previousWorks: [] }],
    cast: ["Secret Actor"],
    castMembers: [{ name: "Secret Actor" }],
    additionalCast: [],
    keyCrew: [],
    shortDescription: "SPOILER SYNOPSIS MUST NOT APPEAR",
    fullDescription: "SPOILER SYNOPSIS MUST NOT APPEAR",
    stillImage: "",
    stillImages: [],
    trailer: null,
    directorVibeTrailer: null,
    meetTheArtist: null,
    priorityScore: 60,
    priorityRank: 2,
    priorityBreakdown: { section: 40, pedigree: 10, buzz: 7, readiness: 3 },
  },
];

describe("share links and shortlist text export", () => {
  const validIds = new Set(["f1", "f2"]);

  it("round-trips encoded share hash preserving statuses and notes", () => {
    const reviews: Record<string, FilmReview> = {
      f1: { status: "must_see", note: "Maya's top pick", updatedAt: "2026-12-14T18:00:00.000Z" },
      f2: { status: "roulette", updatedAt: "2026-12-14T18:01:00.000Z" },
    };
    const { hash, tooLong } = encodeShareHash(reviews);
    expect(hash.startsWith("#s=")).toBe(true);
    expect(tooLong).toBe(false);

    const decoded = decodeShareHash(hash, validIds);
    expect(decoded).not.toBeNull();
    expect(decoded?.f1.status).toBe("must_see");
    expect(decoded?.f1.note).toBe("Maya's top pick");
    expect(decoded?.f2.status).toBe("roulette");
  });

  it("returns null on invalid or empty hashes", () => {
    expect(decodeShareHash("", validIds)).toBeNull();
    expect(decodeShareHash("#s=!!!not-valid!!!", validIds)).toBeNull();
  });

  it("formats group-chat shortlist text while keeping Blind Roulette picks spoiler-free", () => {
    const reviews: Record<string, FilmReview> = {
      f1: { status: "must_see", note: "Matinee Friday", updatedAt: "2026-12-14T18:00:00.000Z" },
      f2: { status: "roulette", updatedAt: "2026-12-14T18:01:00.000Z" },
    };
    const text = formatShortlistText(films, reviews);

    expect(text).toContain("Must See");
    expect(text).toContain("Dennis");
    expect(text).toContain("Matinee Friday");
    expect(text).toContain("Blind Roulette");
    expect(text).toContain("Mystery Wildcard");
    expect(text).not.toContain("SPOILER SYNOPSIS MUST NOT APPEAR");
    expect(text).not.toContain("Secret Actor");
  });
});

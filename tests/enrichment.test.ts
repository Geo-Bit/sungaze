import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NormalizedFilm } from "../scripts/lib/types.ts";
import {
  isDescriptionCorroborated,
  matchMeetTheArtistCandidate,
  parseYoutubeInitialData,
  scoreYoutubeCandidate,
} from "../scripts/lib/youtube.ts";
import {
  fetchWikipediaCastProfiles,
  looksLikePerformer,
} from "../scripts/lib/cast.ts";
import {
  isBoulderMatineeScreening,
  mergeEventiveData,
} from "../scripts/lib/sundance.ts";
import {
  extractVimeoSearchResults,
  searchVimeoTrailer,
  verifyVimeoOembed,
} from "../scripts/lib/vimeo.ts";
import {
  fetchTmdbDirectorWorks,
  fetchTmdbFilmEnrichment,
} from "../scripts/lib/tmdb.ts";
import { fetchWikidataDirectorWorks } from "../scripts/lib/wikidata.ts";
import { enrichProgram } from "../scripts/enrich.ts";

const sampleFilm: NormalizedFilm = {
  id: "6b12d931",
  name: "Dennis",
  url: "https://festival.sundance.org/program/film/6b12d931",
  sections: ["Premieres"],
  category: "feature",
  formats: ["Film", "Feature"],
  genres: ["Romance", "Fiction"],
  interests: [],
  accessibility: [],
  runtime: 117,
  country: "United Kingdom",
  language: "English",
  year: "2026",
  availableOnline: false,
  creatorRole: "Director",
  creatorNames: ["Emily Mortimer"],
  cast: ["Yura Borisov", "Alison Oliver"],
  additionalCast: [],
  keyCrew: [],
  shortDescription: "An English girl falls for a poet in 1990s Moscow.",
  fullDescription: "An English girl falls for a poet in 1990s Moscow.",
  stillImage: "https://example.com/dennis.png",
  stillImages: ["https://example.com/dennis.png"],
  rawTrailerUrl: "",
};

describe("YouTube trailer scoring & parsing", () => {
  it("accepts official studio trailers (e.g. A24) and rejects spam channels, reactions, old uploads, and wrong movies", () => {
    const officialA24 = scoreYoutubeCandidate(
      {
        videoId: "h5yNXyg_wU4",
        title: "The Land of Nod | Official Teaser HD | A24",
        channel: "A24",
        publishedTime: "2 weeks ago",
      },
      { ...sampleFilm, name: "The Land of Nod", creatorNames: ["Kyle Edward Ball"] },
    );
    const spamFarm = scoreYoutubeCandidate(
      {
        videoId: "RF1glRJ3ZmA",
        title: "Dennis Trailer 2027 | Yura Borisov | Emily Mortimer | Sundance Film Festival | Jan 21-31",
        channel: "CircleX Creations",
        publishedTime: "2 days ago",
      },
      sampleFilm,
    );
    const reaction = scoreYoutubeCandidate(
      {
        videoId: "xxxxxxxxxxx",
        title: "Dennis Trailer Reaction & Review Explained Sundance 2027",
        channel: "IGN",
        publishedTime: "1 week ago",
      },
      sampleFilm,
    );
    const wrongMovie = scoreYoutubeCandidate(
      {
        videoId: "yyyyyyyyyyy",
        title: "Dennis the Menace (1993) Official Trailer",
        channel: "Rotten Tomatoes Classic Trailers",
        publishedTime: "6 years ago",
      },
      sampleFilm,
    );
    const oldSameTitle = scoreYoutubeCandidate(
      {
        videoId: "zzzzzzzzzzz",
        title: "The Land of Nod | Official Trailer",
        channel: "Rotten Tomatoes Trailers",
        publishedTime: "5 years ago",
      },
      { ...sampleFilm, name: "The Land of Nod", creatorNames: ["Kyle Edward Ball"] },
    );
    const legacyFilm = scoreYoutubeCandidate(
      {
        videoId: "4CV41hoyS8A",
        title: "Memento (2000) Official Trailer",
        channel: "Rotten Tomatoes Classic Trailers",
        publishedTime: "8 years ago",
      },
      {
        ...sampleFilm,
        name: "Memento",
        sections: ["Legacy"],
        year: "2000",
        creatorNames: ["Christopher Nolan"],
      },
    );
    const accentedLegacy = scoreYoutubeCandidate(
      {
        videoId: "a1b2c3d4e5f",
        title: "Y Tu Mama Tambien Official Trailer #1 - Gael Garcia Bernal Movie (2001) HD",
        channel: "Rotten Tomatoes Classic Trailers",
        publishedTime: "14y ago",
      },
      {
        ...sampleFilm,
        name: "Y tu mamá también",
        sections: ["Legacy"],
        year: "2001",
        creatorNames: ["Alfonso Cuarón"],
      },
    );
    const shortOldUpload = scoreYoutubeCandidate(
      {
        videoId: "f5e4d3c2b1a",
        title: "The Land of Nod | Official Trailer",
        channel: "A24",
        publishedTime: "4y ago",
      },
      { ...sampleFilm, name: "The Land of Nod", creatorNames: ["Kyle Edward Ball"] },
    );
    const wrongTwoWordShow = scoreYoutubeCandidate(
      {
        videoId: "WIL0enG7vt4",
        title: "THE GOOD DAUGHTER Official Trailer (2026) Rose Byrne",
        channel: "KinoCheck.com",
        publishedTime: "1mo ago",
      },
      {
        ...sampleFilm,
        name: "Good Daughter",
        sections: ["Episodic"],
        creatorNames: ["Vanessa Leigh"],
        cast: ["Addie Weyrich"],
      },
    );

    expect(officialA24).toBeGreaterThanOrEqual(70);
    expect(spamFarm).toBe(0);
    expect(reaction).toBe(0);
    expect(wrongMovie).toBe(0);
    expect(oldSameTitle).toBe(0);
    expect(legacyFilm).toBeGreaterThanOrEqual(70);
    expect(accentedLegacy).toBeGreaterThanOrEqual(70);
    expect(shortOldUpload).toBe(0);
    expect(wrongTwoWordShow).toBe(0);

    expect(
      isDescriptionCorroborated(
        "From writer/director Kyle Edward Ball, THE LAND OF NOD – Coming Soon.",
        "The Land of Nod | Official Teaser HD | A24",
        "A24",
        { ...sampleFilm, name: "The Land of Nod", creatorNames: ["Kyle Edward Ball"] },
      ),
    ).toBe(true);

    expect(
      isDescriptionCorroborated(
        "Sisters Charlotte (Meghann Fahy) and Samantha (Rose Byrne) Quinn...",
        "The Good Daughter | Official Trailer | Peacock Original",
        "Peacock",
        {
          ...sampleFilm,
          name: "Good Daughter",
          sections: ["Episodic"],
          creatorNames: ["Vanessa Leigh"],
          cast: ["Addie Weyrich"],
        },
      ),
    ).toBe(false);

    // Date Announcement on Tier 1 HBO collab channel
    const hboDateAnnouncement = scoreYoutubeCandidate(
      {
        videoId: "FSZTwNJbAI8",
        title: "I Love LA Season 2 | Date Announcement | HBO Max",
        channel: "HBO Max and HBO",
        publishedTime: "2 weeks ago",
      },
      {
        ...sampleFilm,
        name: "I Love LA Season 2",
        sections: ["Episodic"],
        category: "episodic",
        creatorNames: ["Rachel Sennott"],
      },
    );
    expect(hboDateAnnouncement).toBeGreaterThanOrEqual(70);

    // International festival & distributor channels
    const rigaTeaser = scoreYoutubeCandidate(
      {
        videoId: "H82AsHiccQY",
        title: "WOMAN UNKNOWN Teaser | RIGA IFF 2026",
        channel: "RIGA IFF",
        publishedTime: "3 months ago",
      },
      {
        ...sampleFilm,
        name: "Woman Unknown",
        sections: ["Spotlight"],
        creatorNames: ["May el-Toukhy"],
      },
    );
    expect(rigaTeaser).toBeGreaterThanOrEqual(70);

    // Legacy film with +1 theatrical release year (2001 Sundance vs 2002 Sony theatrical)
    const dogtownSony = scoreYoutubeCandidate(
      {
        videoId: "0yrEHjl1vFo",
        title: "DOGTOWN AND Z-BOYS [2002] - Official Trailer",
        channel: "Sony Pics at Home",
        publishedTime: "4 years ago",
      },
      {
        ...sampleFilm,
        name: "Dogtown and Z-Boys",
        sections: ["Legacy"],
        year: "2001",
        creatorNames: ["Stacy Peralta"],
      },
    );
    expect(dogtownSony).toBeGreaterThanOrEqual(70);
  });

  it("extracts videoRenderer items including publishedTime from ytInitialData HTML", () => {
    const html = `<html><script>var ytInitialData = {"contents":{"twoColumnSearchResultsRenderer":{"primaryContents":{"sectionListRenderer":{"contents":[{"itemSectionRenderer":{"contents":[{"videoRenderer":{"videoId":"abc123XYZ89","title":{"runs":[{"text":"Dennis Official Teaser Sundance 2027"}]},"ownerText":{"runs":[{"text":"Sundance Institute"}]},"publishedTimeText":{"simpleText":"3 days ago"}}}]}}]}}}}};</script></html>`;
    const parsed = parseYoutubeInitialData(html);
    expect(parsed).toEqual([
      {
        videoId: "abc123XYZ89",
        title: "Dennis Official Teaser Sundance 2027",
        channel: "Sundance Institute",
        publishedTime: "3 days ago",
      },
    ]);
  });

  it("matches official Sundance Institute Meet the Artist 2027 videos strictly by film title", () => {
    const kateFilm = { ...sampleFilm, name: "Kate Might Die" };
    const matched = matchMeetTheArtistCandidate(
      {
        videoId: "MA-HNpxUw0Q",
        title: "Meet the Artist 2027: Mercedes Bryce Morgan on “Kate Might Die”",
        channel: "Sundance Institute",
        duration: "2:12",
      },
      kateFilm,
    );
    expect(matched).toEqual({
      url: "https://www.youtube.com/watch?v=MA-HNpxUw0Q",
      embedUrl: "https://www.youtube-nocookie.com/embed/MA-HNpxUw0Q?rel=0",
      title: "Meet the Artist 2027: Mercedes Bryce Morgan on “Kate Might Die”",
      duration: "2:12",
    });

    // Rejects wrong film even on Sundance Institute channel
    expect(
      matchMeetTheArtistCandidate(
        {
          videoId: "Huyl3qD7dcA",
          title: "Meet the Artist 2027: Jared Lank on “Forerunner”",
          channel: "Sundance Institute",
        },
        kateFilm,
      ),
    ).toBeNull();

    // Rejects non-Sundance channel
    expect(
      matchMeetTheArtistCandidate(
        {
          videoId: "MA-HNpxUw0Q",
          title: "Meet the Artist 2027: Mercedes Bryce Morgan on “Kate Might Die”",
          channel: "Random Reposter",
        },
        kateFilm,
      ),
    ).toBeNull();
  });

  it("fetches cast portraits and Known For credits from Wikipedia/Wikidata while skipping non-performers", async () => {
    expect(looksLikePerformer("American actress (born 1970)")).toBe(true);
    expect(looksLikePerformer("City in Ohio, United States")).toBe(false);

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("en.wikipedia.org")) {
        return new Response(
          JSON.stringify({
            query: {
              pages: {
                "1": {
                  title: "Melissa McCarthy",
                  description: "American actress (born 1970)",
                  thumbnail: { source: "https://example.com/melissa.jpg" },
                  pageprops: { wikibase_item: "Q229048" },
                },
                "2": {
                  title: "Random Town",
                  description: "Town in Colorado",
                  thumbnail: { source: "https://example.com/town.jpg" },
                  pageprops: { wikibase_item: "Q99999" },
                },
              },
            },
          }),
        );
      }
      if (url.includes("query.wikidata.org")) {
        return new Response(
          JSON.stringify({
            results: {
              bindings: [
                {
                  actor: { value: "http://www.wikidata.org/entity/Q229048" },
                  workLabel: { value: "Bridesmaids" },
                },
              ],
            },
          }),
        );
      }
      return new Response("{}", { status: 404 });
    };

    const profiles = await fetchWikipediaCastProfiles(
      ["Melissa McCarthy", "Random Town"],
      mockFetch,
    );
    expect(profiles["melissa mccarthy"]).toEqual({
      imageUrl: "https://example.com/melissa.jpg",
      knownFor: "Bridesmaids",
    });
    expect(profiles["random town"]).toBeUndefined();
  });

  it("extracts and strictly verifies Vimeo teasers and backs off on rate limits", async () => {
    const html = `<a href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fvimeo.com%2F1249250459">Woman Unknown Teaser</a> Directed by May el-Toukhy`;
    const parsed = extractVimeoSearchResults(html);
    expect(parsed[0]?.id).toBe("1249250459");

    const womanFilm = {
      ...sampleFilm,
      name: "Woman Unknown",
      sections: ["Spotlight"],
      creatorNames: ["May el-Toukhy"],
    };

    expect(
      verifyVimeoOembed(
        {
          title: "Woman Unknown Teaser",
          author_name: "Mystic Collective",
          duration: 62,
          upload_date: "2026-11-23 03:30:21",
          description: "Directed by May el-Toukhy",
        },
        "",
        womanFilm,
      ),
    ).toBe(true);

    // Rejects overly long non-trailer uploads
    expect(
      verifyVimeoOembed(
        {
          title: "Woman Unknown Teaser",
          author_name: "Mystic Collective",
          duration: 5400,
          upload_date: "2026-11-23 03:30:21",
          description: "May el-Toukhy",
        },
        "",
        womanFilm,
      ),
    ).toBe(false);

    // Circuit-breaker sets ctx.rateLimited on HTTP 202
    const ctx = { rateLimited: false };
    const limitedFetch: typeof fetch = async () =>
      new Response("challenge", { status: 202 });
    const res = await searchVimeoTrailer(womanFilm, limitedFetch, ctx);
    expect(res).toBeNull();
    expect(ctx.rateLimited).toBe(true);
  });

  it("identifies Sundance 2027 Boulder Matinee Pass screenings (Jan 25-29 before 5 PM MT) and ignores press/online/evening slots", () => {
    // Mon Jan 25, 2027 1:00 PM MST = 20:00Z -> Matinee!
    expect(isBoulderMatineeScreening("2027-01-25T20:00:00.000Z")).toBe(true);
    // Thu Jan 21, 2027 1:00 PM MST = 20:00Z -> Outside Jan 25-29 Matinee Pass window
    expect(isBoulderMatineeScreening("2027-01-21T20:00:00.000Z")).toBe(false);
    // Mon Jan 25, 2027 6:00 PM MST = Jan 26 01:00Z -> Evening (after 5 PM MT)
    expect(isBoulderMatineeScreening("2027-01-26T01:00:00.000Z")).toBe(false);

    const { films, updatedAny } = mergeEventiveData(
      [
        {
          id: "f1",
          name: "Test Feature",
          url: "",
          sections: ["Premieres"],
          formats: ["Film", "Feature"],
          genres: [],
          interests: [],
          accessibility: [],
          runtime: 100,
          country: "US",
          language: "English",
          year: "2027",
          director: "Dir",
          cast: "",
          additionalCast: "",
          credits: {},
          shortDescription: "Desc",
          description: "Desc",
          stillImage: "https://example.com/a.jpg",
          trailerUrl: "",
        },
        {
          id: "f2",
          name: "Evening Only",
          url: "",
          sections: ["Midnight"],
          formats: ["Film", "Feature"],
          genres: [],
          interests: [],
          accessibility: [],
          runtime: 95,
          country: "US",
          language: "English",
          year: "2027",
          director: "Dir 2",
          cast: "",
          additionalCast: "",
          credits: {},
          shortDescription: "Desc",
          description: "Desc",
          stillImage: "https://example.com/b.jpg",
          trailerUrl: "",
        },
      ],
      [
        { id: "f1", trailer_url: "https://vimeo.com/987654321" },
        { id: "f2", trailer_url: "" },
      ],
      [
        {
          start_time: "2027-01-26T19:30:00.000Z", // Tue Jan 26 12:30 PM MT -> Matinee!
          is_virtual: false,
          venue: { name: "Boulder Theater" },
          tags: [{ name: "[S] Screening" }],
          films: [{ id: "f1" }],
        },
        {
          start_time: "2027-01-26T19:30:00.000Z", // Press & Industry -> excluded
          is_virtual: false,
          venue: { name: "Casey" },
          tags: [{ name: "[S] Press & Industry Screening" }],
          films: [{ id: "f2" }],
        },
        {
          start_time: "2027-01-27T02:00:00.000Z", // Tue Jan 26 7:00 PM MT -> Evening only
          is_virtual: false,
          venue: { name: "Boulder Theater" },
          tags: [{ name: "[S] Screening" }],
          films: [{ id: "f2" }],
        },
      ],
    );

    expect(updatedAny).toBe(true);
    expect(films[0].trailerUrl).toBe("https://vimeo.com/987654321");
    expect(films[0].hasMatinee).toBe(true);
    expect(films[0].screenings?.[0]).toContain("Boulder Theater");
    expect(films[1].hasMatinee).toBe(false);
  });
});

describe("TMDB & Wikidata enrichment with mocked fetch", () => {
  it("extracts top 3 previous director works before 2027 from TMDB", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/search/person")) {
        return new Response(
          JSON.stringify({
            results: [{ id: 42, name: "Emily Mortimer", popularity: 19.5 }],
          }),
        );
      }
      if (url.includes("/person/42/combined_credits")) {
        return new Response(
          JSON.stringify({
            crew: [
              { job: "Director", title: "Dennis", release_date: "2027-01-22", popularity: 12, vote_count: 10 },
              { job: "Director", name: "The Pursuit of Love", first_air_date: "2021-05-09", popularity: 18, vote_count: 220 },
              { job: "Writer", title: "Not Directed", release_date: "2018-01-01", popularity: 99, vote_count: 500 },
              { job: "Director", name: "Doll & Em", first_air_date: "2014-02-18", popularity: 9, vote_count: 60 },
            ],
          }),
        );
      }
      return new Response("{}", { status: 404 });
    };

    const res = await fetchTmdbDirectorWorks("Emily Mortimer", "test-key", mockFetch);
    expect(res.popularity).toBe(19.5);
    expect(res.previousWorks).toEqual([
      { title: "The Pursuit of Love", year: "2021" },
      { title: "Doll & Em", year: "2014" },
    ]);
  });

  it("extracts official YouTube trailer with nocookie embed from TMDB movie videos", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/search/movie")) {
        return new Response(
          JSON.stringify({
            results: [
              { id: 999, title: "Dennis", release_date: "2026-12-01", popularity: 24.4 },
            ],
          }),
        );
      }
      if (url.includes("/movie/999?")) {
        return new Response(
          JSON.stringify({
            id: 999,
            popularity: 24.4,
            credits: { crew: [{ job: "Director", name: "Emily Mortimer" }] },
            videos: {
              results: [
                { site: "YouTube", type: "Trailer", key: "Z1x2C3v4B5n", name: "Official Trailer", official: true },
              ],
            },
          }),
        );
      }
      return new Response("{}", { status: 404 });
    };

    const res = await fetchTmdbFilmEnrichment(sampleFilm, "test-key", mockFetch);
    expect(res.popularity).toBe(24.4);
    expect(res.trailer).toEqual({
      url: "https://www.youtube.com/watch?v=Z1x2C3v4B5n",
      embedUrl: "https://www.youtube-nocookie.com/embed/Z1x2C3v4B5n?rel=0",
      provider: "youtube",
      title: "Official Trailer",
      source: "tmdb",
    });
  });

  it("handles Wikidata failures gracefully without throwing", async () => {
    const failingFetch: typeof fetch = async () =>
      new Response("error", { status: 500 });
    const works = await fetchWikidataDirectorWorks("Emily Mortimer", failingFetch);
    expect(works).toEqual([]);
  });

  it("runs enrichProgram cleanly in zero-key mode and writes films.json + cache", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sungaze-enrich-"));
    const inputPath = path.join(tmpDir, "program.json");
    const cachePath = path.join(tmpDir, "cache.json");
    const outputPath = path.join(tmpDir, "films.json");

    fs.writeFileSync(
      inputPath,
      JSON.stringify({
        count: 2,
        films: [
          {
            id: "fake1",
            name: "Fake Premiere 1",
            url: "",
            sections: ["Premieres"],
            formats: ["Film", "Feature"],
            genres: [],
            interests: [],
            accessibility: [],
            runtime: 120,
            country: "US",
            language: "English",
            year: "2027",
            director: "Vivaldi",
            cast: "",
            additionalCast: "",
            credits: {},
            shortDescription: "Fake",
            description: "Fake",
            stillImage: "",
            trailerUrl: "",
          },
          {
            id: "real1",
            name: "Dennis",
            url: "https://festival.sundance.org/program/film/real1",
            sections: ["Premieres"],
            formats: ["Film", "Feature"],
            genres: ["Romance"],
            interests: [],
            accessibility: [],
            runtime: 117,
            country: "UK",
            language: "English",
            year: "2026",
            director: "Emily  Mortimer",
            cast: "Yura Borisov",
            additionalCast: "",
            credits: {},
            shortDescription: "An awkward English girl falls for a poet.",
            description: "An awkward English girl falls for a poet.",
            stillImage: "https://example.com/dennis.png",
            trailerUrl: "",
          },
        ],
      }),
    );

    const program = await enrichProgram({
      inputPath,
      cachePath,
      outputPath,
      tmdbApiKey: "",
      skipNetwork: true,
    });

    expect(program.sourceStats.rawCount).toBe(2);
    expect(program.sourceStats.filteredCount).toBe(1);
    expect(program.sourceStats.tmdbEnabled).toBe(false);
    expect(program.films[0].name).toBe("Dennis");
    expect(program.films[0].directors[0].name).toBe("Emily Mortimer");
    expect(program.films[0].priorityRank).toBe(1);
    expect(fs.existsSync(outputPath)).toBe(true);
    expect(fs.existsSync(cachePath)).toBe(true);
  });
});

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  CastMember,
  DirectorProfile,
  DirectorVibeTrailer,
  EnrichedProgram,
  MeetTheArtistVideo,
  TrailerInfo,
} from "../src/types/film.ts";
import { fetchWikipediaCastProfiles } from "./lib/cast.ts";
import { normalizeProgram } from "./lib/normalize.ts";
import { rankFilms, type RankingSignals, type UnrankedFilm } from "./lib/ranker.ts";
import { fetchSundanceProgram, parseTrailerUrl } from "./lib/sundance.ts";
import {
  fetchTmdbCastProfile,
  fetchTmdbDirectorWorks,
  fetchTmdbFilmEnrichment,
  fetchTmdbWorkTrailer,
} from "./lib/tmdb.ts";
import type { EnrichmentCache, NormalizedFilm } from "./lib/types.ts";
import { fetchWikidataDirectorWorks } from "./lib/wikidata.ts";
import { searchVimeoTrailer, type VimeoSearchContext } from "./lib/vimeo.ts";
import {
  searchDirectorWorkTrailer,
  searchMeetTheArtist,
  searchYoutubeTrailer,
} from "./lib/youtube.ts";

const PERSON_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const WORK_TRAILER_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const TRAILER_RECHECK_MS = 20 * 60 * 60 * 1000;

export interface EnrichOptions {
  inputPath?: string;
  cachePath?: string;
  outputPath?: string;
  tmdbApiKey?: string;
  skipNetwork?: boolean;
  concurrency?: number;
  fetchImpl?: typeof fetch;
}

function loadCache(cachePath: string): EnrichmentCache {
  try {
    if (fs.existsSync(cachePath)) {
      const parsed = JSON.parse(
        fs.readFileSync(cachePath, "utf8"),
      ) as Partial<EnrichmentCache>;
      if (parsed.version === 1) {
        return {
          version: 1,
          people: parsed.people ?? {},
          cast: parsed.cast ?? {},
          films: parsed.films ?? {},
          workTrailers: parsed.workTrailers ?? {},
        };
      }
    }
  } catch {
    // Fall back to fresh cache if corrupted
  }
  return { version: 1, people: {}, cast: {}, films: {}, workTrailers: {} };
}

function isFresh(isoDate: string | undefined, ttlMs: number): boolean {
  if (!isoDate) return false;
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < ttlMs;
}

async function runPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

export async function enrichProgram(
  options: EnrichOptions = {},
): Promise<EnrichedProgram> {
  const rootDir = process.cwd();
  const inputPath = options.inputPath ?? path.join(rootDir, "data/program.json");
  const cachePath =
    options.cachePath ?? path.join(rootDir, "data/enrichment-cache.json");
  const outputPath =
    options.outputPath ?? path.join(rootDir, "public/data/films.json");
  const tmdbApiKey = (options.tmdbApiKey ?? process.env.TMDB_API_KEY ?? "").trim();
  const skipNetwork = options.skipNetwork ?? false;
  const concurrency = options.concurrency ?? 4;
  const fetchImpl = options.fetchImpl ?? fetch;

  const { films: rawFilms, refreshedLive } = await fetchSundanceProgram(inputPath, {
    skipNetwork,
    fetchImpl,
  });
  const normalizedFilms = normalizeProgram(rawFilms);
  const cache = loadCache(cachePath);
  const nowIso = new Date().toISOString();

  // 1. Resolve unique directors/creators (TMDB primary, Wikidata fallback)
  const uniqueDirectors = Array.from(
    new Set(normalizedFilms.flatMap((f) => f.creatorNames)),
  );

  if (!skipNetwork) {
    await runPool(uniqueDirectors, concurrency, async (name) => {
      const key = name.toLowerCase();
      const cached = cache.people[key];
      const needsTmdbUpgrade =
        Boolean(tmdbApiKey) && cached?.source !== "tmdb";
      if (cached && isFresh(cached.checkedAt, PERSON_CACHE_TTL_MS) && !needsTmdbUpgrade) {
        return;
      }

      if (tmdbApiKey) {
        const tmdb = await fetchTmdbDirectorWorks(name, tmdbApiKey, fetchImpl);
        if (tmdb.previousWorks.length > 0 || tmdb.popularity > 0) {
          cache.people[key] = {
            previousWorks: tmdb.previousWorks,
            popularity: tmdb.popularity,
            source: "tmdb",
            checkedAt: nowIso,
          };
          return;
        }
      }

      const wikiWorks = await fetchWikidataDirectorWorks(name, fetchImpl);
      if (wikiWorks.length > 0 || !cached) {
        cache.people[key] = {
          previousWorks: wikiWorks.length > 0 ? wikiWorks : cached?.previousWorks ?? [],
          popularity: cached?.popularity ?? 0,
          source: wikiWorks.length > 0 ? "wikidata" : cached?.source ?? "none",
          checkedAt: nowIso,
        };
      }
    });
  }

  // 2. Resolve top-billed cast portraits + "Known For" credits (TMDB primary, batched Wikipedia/Wikidata fallback)
  if (!skipNetwork) {
    const uniqueCast = Array.from(
      new Set(normalizedFilms.flatMap((f) => f.cast.slice(0, 5))),
    );

    if (tmdbApiKey) {
      await runPool(uniqueCast, concurrency, async (actorName) => {
        const key = actorName.toLowerCase();
        const cached = cache.cast[key];
        const needsUpgrade = cached?.source !== "tmdb";
        if (cached && isFresh(cached.checkedAt, PERSON_CACHE_TTL_MS) && !needsUpgrade) {
          return;
        }
        const profile = await fetchTmdbCastProfile(actorName, tmdbApiKey, fetchImpl);
        cache.cast[key] = {
          popularity: profile.popularity,
          ...(profile.imageUrl ? { imageUrl: profile.imageUrl } : {}),
          ...(profile.knownFor ? { knownFor: profile.knownFor } : {}),
          source: profile.imageUrl || profile.knownFor ? "tmdb" : "none",
          checkedAt: nowIso,
        };
      });
    }

    const needWikiCast = uniqueCast.filter((name) => {
      const cached = cache.cast[name.toLowerCase()];
      if (!cached) return true;
      if (cached.imageUrl || cached.knownFor) {
        return !isFresh(cached.checkedAt, PERSON_CACHE_TTL_MS);
      }
      return !isFresh(cached.checkedAt, PERSON_CACHE_TTL_MS);
    });

    if (needWikiCast.length > 0) {
      const wikiProfiles = await fetchWikipediaCastProfiles(needWikiCast, fetchImpl);
      for (const actorName of needWikiCast) {
        const key = actorName.toLowerCase();
        const existing = cache.cast[key];
        const wiki = wikiProfiles[key];
        cache.cast[key] = {
          popularity: existing?.popularity ?? 0,
          ...(wiki?.imageUrl
            ? { imageUrl: wiki.imageUrl }
            : existing?.imageUrl
              ? { imageUrl: existing.imageUrl }
              : {}),
          ...(wiki?.knownFor
            ? { knownFor: wiki.knownFor }
            : existing?.knownFor
              ? { knownFor: existing.knownFor }
              : {}),
          source:
            wiki?.imageUrl || wiki?.knownFor
              ? "wikipedia"
              : existing?.source ?? "none",
          checkedAt: nowIso,
        };
      }
    }
  }

  // 3. Resolve trailers, Meet the Artist 2027 videos, Director's Vibe trailers & extra stills
  const workTrailersCache = cache.workTrailers ?? (cache.workTrailers = {});
  const vimeoCtx: VimeoSearchContext = { rateLimited: false };

  const resolveFilm = async (
    film: NormalizedFilm,
  ): Promise<{ film: UnrankedFilm; signals: RankingSignals }> => {
    const cachedFilm = cache.films[film.id];
    let trailer: TrailerInfo | null =
      parseTrailerUrl(film.rawTrailerUrl, "sundance") ??
      cachedFilm?.trailer ??
      null;
    let meetTheArtist: MeetTheArtistVideo | null =
      cachedFilm?.meetTheArtist ?? null;
    let extraStills: string[] = cachedFilm?.extraStills ?? [];
    let tmdbPopularity = cachedFilm?.tmdbPopularity ?? 0;

    if (!skipNetwork) {
      const needsTmdbCheck =
        Boolean(tmdbApiKey) &&
        (!cachedFilm?.tmdbCheckedAt ||
          !isFresh(cachedFilm.tmdbCheckedAt, TRAILER_RECHECK_MS));

      if (needsTmdbCheck) {
        const tmdbFilm = await fetchTmdbFilmEnrichment(film, tmdbApiKey, fetchImpl);
        if (tmdbFilm.popularity > 0) {
          tmdbPopularity = tmdbFilm.popularity;
        }
        if (tmdbFilm.trailer && (!trailer || trailer.source === "youtube" || trailer.source === "vimeo")) {
          trailer = tmdbFilm.trailer;
        }
        if (tmdbFilm.extraStills.length > 0) {
          extraStills = tmdbFilm.extraStills;
        }
      }

      const shouldSearchTrailer =
        !trailer &&
        (!cachedFilm?.trailerCheckedAt ||
          !isFresh(cachedFilm.trailerCheckedAt, TRAILER_RECHECK_MS));

      if (shouldSearchTrailer) {
        const ytTrailer = await searchYoutubeTrailer(film, fetchImpl);
        if (ytTrailer) {
          trailer = ytTrailer;
        } else if (!vimeoCtx.rateLimited) {
          const vimeoTrailer = await searchVimeoTrailer(film, fetchImpl, vimeoCtx);
          if (vimeoTrailer) {
            trailer = vimeoTrailer;
          }
        }
      }

      const shouldSearchMeetArtist =
        !meetTheArtist &&
        !film.sections.some((s) => s.toLowerCase() === "legacy") &&
        (!cachedFilm?.meetTheArtistCheckedAt ||
          !isFresh(cachedFilm.meetTheArtistCheckedAt, TRAILER_RECHECK_MS));

      if (shouldSearchMeetArtist) {
        const mta = await searchMeetTheArtist(film, fetchImpl);
        if (mta) {
          meetTheArtist = mta;
        }
      }

      cache.films[film.id] = {
        trailer,
        meetTheArtist,
        ...(extraStills.length > 0 ? { extraStills } : {}),
        tmdbPopularity,
        trailerCheckedAt: nowIso,
        meetTheArtistCheckedAt: nowIso,
        ...(tmdbApiKey
          ? { tmdbCheckedAt: nowIso }
          : cachedFilm?.tmdbCheckedAt
            ? { tmdbCheckedAt: cachedFilm.tmdbCheckedAt }
            : {}),
      };
    }

    const selfTitleKey = film.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const directors: DirectorProfile[] = film.creatorNames.map((name) => {
      const entry = cache.people[name.toLowerCase()];
      const previousWorks = (entry?.previousWorks ?? []).filter(
        (w) => w.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() !== selfTitleKey,
      );
      return {
        name,
        previousWorks,
        ...(entry?.popularity ? { popularity: entry.popularity } : {}),
      };
    });

    // Resolve Director's Vibe trailer from the director's top prior work when no 2027 trailer exists yet
    let directorVibeTrailer: DirectorVibeTrailer | null = null;
    if (!trailer) {
      for (const dir of directors) {
        for (const work of dir.previousWorks.slice(0, 2)) {
          const workKey = `${dir.name.toLowerCase()}::${work.title.toLowerCase()}`;
          let cachedWork = workTrailersCache[workKey];
          if (
            !skipNetwork &&
            (!cachedWork || !isFresh(cachedWork.checkedAt, WORK_TRAILER_CACHE_TTL_MS))
          ) {
            let found: TrailerInfo | null = null;
            if (tmdbApiKey) {
              found = await fetchTmdbWorkTrailer(work, dir.name, tmdbApiKey, fetchImpl);
            }
            if (!found) {
              found = await searchDirectorWorkTrailer(work, dir.name, fetchImpl);
            }
            cachedWork = { trailer: found, checkedAt: nowIso };
            workTrailersCache[workKey] = cachedWork;
          }
          if (cachedWork?.trailer) {
            directorVibeTrailer = {
              workTitle: work.title,
              ...(work.year ? { workYear: work.year } : {}),
              directorName: dir.name,
              trailer: cachedWork.trailer,
            };
            break;
          }
        }
        if (directorVibeTrailer) break;
      }
    }

    const castMembers: CastMember[] = film.cast.slice(0, 5).map((actor) => {
      const entry = cache.cast[actor.toLowerCase()];
      return {
        name: actor,
        ...(entry?.imageUrl ? { imageUrl: entry.imageUrl } : {}),
        ...(entry?.knownFor ? { knownFor: entry.knownFor } : {}),
      };
    });

    const castProminence = film.cast.slice(0, 3).reduce((max, actor) => {
      const pop = cache.cast[actor.toLowerCase()]?.popularity ?? 0;
      return Math.max(max, pop);
    }, 0);

    const stillImages = Array.from(
      new Set([...film.stillImages, ...extraStills].filter(Boolean)),
    );

    const unranked: UnrankedFilm = {
      id: film.id,
      name: film.name,
      url: film.url,
      sections: film.sections,
      category: film.category,
      formats: film.formats,
      genres: film.genres,
      interests: film.interests,
      accessibility: film.accessibility,
      runtime: film.runtime,
      country: film.country,
      language: film.language,
      year: film.year,
      availableOnline: film.availableOnline,
      ...(film.hasMatinee !== undefined ? { hasMatinee: film.hasMatinee } : {}),
      ...(film.screenings?.length ? { screenings: film.screenings } : {}),
      ...(film.screeningSlots?.length
        ? { screeningSlots: film.screeningSlots }
        : {}),
      creatorRole: film.creatorRole,
      directors,
      cast: film.cast,
      castMembers,
      additionalCast: film.additionalCast,
      keyCrew: film.keyCrew,
      shortDescription: film.shortDescription,
      fullDescription: film.fullDescription,
      stillImage: film.stillImage,
      stillImages,
      trailer,
      directorVibeTrailer,
      meetTheArtist,
    };

    return {
      film: unranked,
      signals: { tmdbPopularity, castProminence },
    };
  };

  const resolved: Array<{ film: UnrankedFilm; signals: RankingSignals }> = new Array(
    normalizedFilms.length,
  );
  // Keep YouTube/TMDB film lookup concurrency modest to prevent rate-limiting
  await runPool(normalizedFilms, Math.min(concurrency, 2), async (film, idx) => {
    resolved[idx] = await resolveFilm(film);
  });

  const rankedFilms = rankFilms(resolved);
  const withTrailer = rankedFilms.filter((f) => Boolean(f.trailer)).length;
  const withDirectorVibe = rankedFilms.filter((f) =>
    Boolean(f.directorVibeTrailer),
  ).length;
  const withMeetTheArtist = rankedFilms.filter((f) =>
    Boolean(f.meetTheArtist),
  ).length;
  const withCastPortraits = rankedFilms.filter((f) =>
    f.castMembers.some((c) => Boolean(c.imageUrl)),
  ).length;
  const withDirectorHistory = rankedFilms.filter((f) =>
    f.directors.some((d) => d.previousWorks.length > 0),
  ).length;

  // Preserve generatedAt if the catalog payload itself is unchanged so quiet nights don't trigger no-op redeploys
  let effectiveGeneratedAt = nowIso;
  try {
    if (fs.existsSync(outputPath)) {
      const prev = JSON.parse(
        fs.readFileSync(outputPath, "utf8"),
      ) as Partial<EnrichedProgram>;
      if (
        prev.generatedAt &&
        JSON.stringify(prev.films) === JSON.stringify(rankedFilms) &&
        JSON.stringify(prev.sourceStats) ===
          JSON.stringify({
            rawCount: rawFilms.length,
            filteredCount: rankedFilms.length,
            withTrailer,
            withDirectorVibe,
            withMeetTheArtist,
            withCastPortraits,
            withDirectorHistory,
            tmdbEnabled: Boolean(tmdbApiKey),
          })
      ) {
        effectiveGeneratedAt = prev.generatedAt;
      }
    }
  } catch {
    // Ignore parse error and use fresh timestamp
  }

  const program: EnrichedProgram = {
    generatedAt: effectiveGeneratedAt,
    festival: "Sundance 2027",
    sourceStats: {
      rawCount: rawFilms.length,
      filteredCount: rankedFilms.length,
      withTrailer,
      withDirectorVibe,
      withMeetTheArtist,
      withCastPortraits,
      withDirectorHistory,
      tmdbEnabled: Boolean(tmdbApiKey),
    },
    films: rankedFilms,
  };

  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, `${JSON.stringify(cache, null, 2)}\n`, "utf8");

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(program, null, 2)}\n`, "utf8");

  if (!skipNetwork) {
    const withMatinee = rankedFilms.filter((f) => f.hasMatinee).length;
    console.log(
      `[sungaze:enrich] ${rankedFilms.length} films ranked (${withTrailer} trailers, ${withDirectorVibe} director vibe clips, ${withMeetTheArtist} Meet the Artist, ${withCastPortraits} w/ cast portraits, ${withMatinee} matinee-eligible, liveSundance=${refreshedLive}, tmdb=${Boolean(tmdbApiKey)})`,
    );
  }

  return program;
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCli) {
  enrichProgram().catch((err) => {
    console.error("[sungaze:enrich] Fatal error:", err);
    process.exitCode = 1;
  });
}

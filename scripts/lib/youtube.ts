import type {
  DirectorWork,
  MeetTheArtistVideo,
  TrailerInfo,
} from "../../src/types/film.ts";
import type { NormalizedFilm } from "./types.ts";

export interface YoutubeCandidate {
  videoId: string;
  title: string;
  channel?: string;
  publishedTime?: string;
  duration?: string;
  snippet?: string;
}

const BANNED_TITLE_RE =
  /\b(reaction|review|explained|breakdown|full movie|soundtrack|ost|podcast|interview|red carpet|press conference|recap|parody|gameplay|lyrics|karaoke|audition|unboxing|release\s+date|cast\s*and\s*crew|cast\s*&\s*crew|castandcrew|concept\s+trailer|fan\s+trailer|fan\s+made|everything\s+we\s+know|ending\s+explained|trailer\s+drops)\b/i;

const TRAILER_KEYWORD_RE =
  /\b(official\s+trailer|official\s+teaser|teaser\s+trailer|trailer|teaser|first\s+look|date\s+announcement|sneak\s+peek|official\s+clip|new\s+clip\s+official|clip\s+oficial|offizieller\s+(?:teaser|trailer)|tr[aá]iler(?:\s+(?:oficial|internacional))?|bande[- ]annonce)\b/i;

const OLD_YEAR_RE = /\b(19\d{2}|200\d|201\d|202[0-4])\b/;
const OLD_UPLOAD_RE = /\b([2-9]|\d{2,})\s*(?:years?|y)\s+ago\b/i;

// Official studios, distributors, streamers, and festivals
const TIER1_CHANNELS = [
  "a24",
  "neon",
  "sundance institute",
  "sundance film festival",
  "searchlight pictures",
  "fox searchlight",
  "mubi",
  "focus features",
  "sony pictures classics",
  "sony pictures entertainment",
  "sony pics at home",
  "sony pictures",
  "ifc films",
  "ifc midnight",
  "shudder",
  "magnolia pictures",
  "bleecker street",
  "janus films",
  "the criterion collection",
  "criterion collection",
  "netflix",
  "hbo",
  "hbo max",
  "max",
  "apple tv",
  "prime video",
  "amazon mgm studios",
  "hulu",
  "fx networks",
  "showtime",
  "peacock",
  "paramount pictures",
  "universal pictures",
  "warner bros pictures",
  "lionsgate movies",
  "lionsgate",
  "miramax",
  "studiocanal",
  "curzon",
  "picturehouse",
  "altitude film",
  "vertical",
  "oscilloscope laboratories",
  "greenwich entertainment",
  "roadside attractions",
  "utopia",
  "music box films",
  "kino lorber",
  "strand releasing",
  "dogwoof",
  "national geographic",
  "pbs",
  "bbc film",
  "film4",
  "bfi",
  "metrograph",
  "rlje films",
  "well go usa",
  "20th century studios",
  "walt disney studios",
  "columbia pictures",
  "mgm",
  "annapurna pictures",
  "blumhouse",
  "topic studios",
  "xyz films",
  "magnet releasing",
  "samuel goldwyn films",
  "gravitas ventures",
  // International distributors, sales agents & public broadcasters
  "filmcoopi",
  "karma films",
  "pathe",
  "mk2",
  "wild bunch",
  "charades",
  "the match factory",
  "match factory",
  "memento international",
  "memento distribution",
  "film movement",
  "trustnordisk",
  "nordisk film",
  "sf studios",
  "goodfellas",
  "beta cinema",
  "madman",
  "transmission films",
  "mongrel media",
  "elevation pictures",
  "cohen media",
  "hanway films",
  "bankside films",
  "arte",
  "channel 4",
  "itvx",
  "cbc",
  "nfb",
  "screen australia",
  // Major international film festivals
  "tiff",
  "tribeca",
  "sxsw",
  "festival de cannes",
  "berlinale",
  "riga iff",
  "la biennale di venezia",
  "venice film festival",
  "locarno film festival",
  "iffr",
  "rotterdam film festival",
  "idfa",
  "cph dox",
  "karlovy vary",
  "san sebastian",
  "hot docs",
  "film at lincoln center",
  "nyff",
  "telluride",
];

// Established official trailer aggregators & major festival press outlets
const TIER2_CHANNELS = [
  "rotten tomatoes trailers",
  "rotten tomatoes tv",
  "rotten tomatoes indie",
  "rotten tomatoes classic trailers",
  "kinocheck",
  "kinocheckcom",
  "kinocheck international",
  "ign",
  "ign movie trailers",
  "joblo movie trailers",
  "joblo horror",
  "joblo horror 4k",
  "joblo streaming",
  "joblo animated videos",
  "one media",
  "boxoffice trailers",
  "filmselect",
  "filmselect trailer",
  "indiewire",
  "the hollywood reporter",
  "variety",
  "deadline hollywood",
  "vanity fair",
  "entertainment tonight",
  "letterboxd",
  "firstshowing",
  "comingsoon",
  "the upcoming",
  "redazione venezianews",
  "movieclips",
  "fandango",
  "screen international",
  "cineuropa",
  "festival scope",
  "allocine",
];

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normalizeWords(value: string): string {
  return stripAccents(value)
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function getTrustedChannelTier(channel: string | undefined): 0 | 1 | 2 {
  const norm = normalizeWords(channel ?? "");
  if (!norm) return 0;
  if (TIER1_CHANNELS.some((c) => norm === c || norm.startsWith(`${c} `))) {
    return 1;
  }
  if (TIER2_CHANNELS.some((c) => norm === c || norm.startsWith(`${c} `))) {
    return 2;
  }
  return 0;
}

export function hasExactFilmTitleBoundary(
  rawVideoTitle: string,
  filmName: string,
): boolean {
  const filmNorm = normalizeWords(filmName);
  const videoAscii = stripAccents(rawVideoTitle);
  const videoNorm = normalizeWords(videoAscii);
  if (!filmNorm || !videoNorm) return false;

  const boundaryRe = new RegExp(`(^|\\s)${escapeRegExp(filmNorm)}($|\\s)`);
  if (!boundaryRe.test(videoNorm)) return false;

  // Inspect what immediately follows the film title in the raw title (preserving delimiters)
  const filmWords = filmNorm.split(" ").filter(Boolean);
  const loosePattern = filmWords.map((w) => escapeRegExp(w)).join("[^a-z0-9]+");
  const rawMatch = videoAscii.match(
    new RegExp(`(^|[^a-z0-9])(${loosePattern})($|[^a-z0-9].*)`, "i"),
  );
  if (!rawMatch) return false;

  // Ensure short 1-2 word titles aren't matched inside a prefixed title (e.g. "Good Daughter" inside "The Good Daughter")
  const leading = videoAscii.slice(0, rawMatch.index ?? 0).trim();
  if (filmWords.length <= 2 && leading.length > 0 && !/[|–—:(\[\-/]$/.test(leading)) {
    return false;
  }

  const trailing = (rawMatch[3] ?? "").trim();
  if (!trailing) return true;

  if (/^[|–—:(\[\-/]/.test(trailing)) return true;
  if (
    /^(official|offizieller|teaser|trailer|first\s+look|date\s+announcement|sneak\s+peek|new\s+clip|clip|bande|hd|4k|202[567]|19\d{2}|20[01]\d|us\b|uk\b|new\b|final\b|red\s+band|main\b|sundance\b|movie\b|film\b|series\b|season\b|by\b)/i.test(
      trailing,
    )
  ) {
    return true;
  }

  // For short titles (1–2 words), reject continuations like "Animal Kingdom" or "Dennis the Menace"
  if (filmWords.length <= 2) {
    return false;
  }

  return true;
}

export function isDescriptionCorroborated(
  descriptionText: string,
  title: string,
  channel: string,
  film: NormalizedFilm,
): boolean {
  const combined = normalizeWords(`${title} ${channel} ${descriptionText}`);
  if (!combined) return false;

  if (/\bsundance\b/.test(combined)) return true;

  const isLegacy = film.sections.some((s) => s.toLowerCase() === "legacy");
  const legacyYearNum =
    isLegacy && film.year && /^\d{4}$/.test(film.year) ? Number(film.year) : 0;
  if (legacyYearNum > 0) {
    const yearMatches = combined.match(/\b(19\d{2}|20\d{2})\b/g) ?? [];
    if (yearMatches.some((y) => Math.abs(Number(y) - legacyYearNum) <= 1)) {
      return true;
    }
  }

  const nameTokens = [
    ...film.creatorNames,
    ...film.cast.slice(0, 5),
  ]
    .flatMap((name) => {
      const parts = normalizeWords(name).split(" ").filter((p) => p.length >= 4);
      // Use surname (and penultimate part for multi-part surnames like "Kouemo Yanghu")
      return parts.slice(-2);
    })
    .filter((token) => token.length >= 4);

  if (nameTokens.length === 0) {
    // Film has neither director nor cast listed (rare New Frontier entry): accept trusted channel + title
    return true;
  }

  return nameTokens.some((token) =>
    new RegExp(`(^|\\s)${escapeRegExp(token)}($|\\s)`).test(combined),
  );
}

export function scoreYoutubeCandidate(
  candidate: YoutubeCandidate,
  film: NormalizedFilm,
): number {
  const rawTitle = candidate.title.trim();
  if (!rawTitle || !/^[A-Za-z0-9_-]{11}$/.test(candidate.videoId)) return 0;
  if (BANNED_TITLE_RE.test(rawTitle)) return 0;
  if (!TRAILER_KEYWORD_RE.test(rawTitle)) return 0;

  const channelTier = getTrustedChannelTier(candidate.channel);
  if (channelTier === 0) return 0;

  if (!hasExactFilmTitleBoundary(rawTitle, film.name)) return 0;

  const isLegacy = film.sections.some((s) => s.toLowerCase() === "legacy");

  if (!isLegacy) {
    if (OLD_YEAR_RE.test(rawTitle)) return 0;
    if (candidate.publishedTime && OLD_UPLOAD_RE.test(candidate.publishedTime)) {
      return 0;
    }
  } else if (film.year && /^\d{4}$/.test(film.year)) {
    // Allow ±1 year for Legacy films (Sundance premiere year vs theatrical release year, e.g. 2001 vs 2002)
    const targetYear = Number(film.year);
    const yearMatches = rawTitle.match(/\b(19\d{2}|20\d{2})\b/g);
    if (
      yearMatches &&
      !yearMatches.some(
        (y) =>
          Math.abs(Number(y) - targetYear) <= 1 || y === "2026" || y === "2027",
      )
    ) {
      return 0;
    }
  }

  const titleNorm = normalizeWords(rawTitle);
  const channelNorm = normalizeWords(candidate.channel ?? "");
  const combined = `${titleNorm} ${channelNorm}`;

  const filmWordCount = normalizeWords(film.name).split(" ").filter(Boolean).length;

  let score = 40;
  score += channelTier === 1 ? 35 : 25;

  if (/\b(official\s+(trailer|teaser)|offizieller\s+(teaser|trailer)|tr[aá]iler\s+(oficial|internacional)|date\s+announcement)\b/i.test(rawTitle)) {
    score += 8;
  }

  let extraCorroboration = false;
  if (isLegacy && film.year && /^\d{4}$/.test(film.year)) {
    const targetYear = Number(film.year);
    const yearMatches = rawTitle.match(/\b(19\d{2}|20\d{2})\b/g) ?? [];
    if (yearMatches.some((y) => Math.abs(Number(y) - targetYear) <= 1)) {
      score += 10;
      extraCorroboration = true;
    }
  }
  if (/\b(sundance|venice|venezia|cannes|tiff|riga\s+iff|bfi\s+london|berlinale|locarno)\b/.test(combined)) {
    score += 10;
    extraCorroboration = true;
  }
  if (/\b202[67]\b/.test(rawTitle)) {
    score += 5;
  }

  const creatorSurnames = film.creatorNames
    .map((n) => normalizeWords(n).split(" ").at(-1) ?? "")
    .filter((s) => s.length >= 4);
  if (creatorSurnames.some((s) => combined.includes(s))) {
    score += 12;
    extraCorroboration = true;
  }

  const castSurnames = film.cast
    .slice(0, 4)
    .map((n) => normalizeWords(n).split(" ").at(-1) ?? "")
    .filter((s) => s.length >= 4);
  if (castSurnames.some((s) => combined.includes(s))) {
    score += 12;
    extraCorroboration = true;
  }

  if (filmWordCount <= 2 && channelTier === 2 && !extraCorroboration) {
    return 60;
  }

  return Math.min(100, score);
}

function collectVideoRenderers(
  node: unknown,
  out: YoutubeCandidate[],
  depth = 0,
): void {
  if (!node || typeof node !== "object" || depth > 20 || out.length >= 18) {
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectVideoRenderers(item, out, depth + 1);
    }
    return;
  }

  const record = node as Record<string, unknown>;
  if (record.videoRenderer && typeof record.videoRenderer === "object") {
    const vr = record.videoRenderer as Record<string, unknown>;
    const videoId = typeof vr.videoId === "string" ? vr.videoId : "";
    const titleObj = vr.title as
      | { runs?: Array<{ text?: string }>; simpleText?: string }
      | undefined;
    const title =
      titleObj?.runs?.map((r) => r.text ?? "").join("") ??
      titleObj?.simpleText ??
      "";
    const ownerObj = vr.ownerText as
      | { runs?: Array<{ text?: string }> }
      | undefined;
    const channel = ownerObj?.runs?.map((r) => r.text ?? "").join("") ?? "";
    const pubObj = vr.publishedTimeText as { simpleText?: string } | undefined;
    const publishedTime = pubObj?.simpleText ?? "";
    const lenObj = vr.lengthText as { simpleText?: string } | undefined;
    const duration = lenObj?.simpleText ?? "";
    const snippetsArr = vr.detailedMetadataSnippets as
      | Array<{ snippetText?: { runs?: Array<{ text?: string }> } }>
      | undefined;
    const snippet =
      snippetsArr?.[0]?.snippetText?.runs?.map((r) => r.text ?? "").join("") ?? "";

    if (videoId && title) {
      out.push({
        videoId,
        title,
        channel,
        ...(publishedTime ? { publishedTime } : {}),
        ...(duration ? { duration } : {}),
        ...(snippet ? { snippet } : {}),
      });
    }
    return;
  }

  for (const value of Object.values(record)) {
    if (value && typeof value === "object") {
      collectVideoRenderers(value, out, depth + 1);
    }
  }
}

export function parseYoutubeInitialData(html: string): YoutubeCandidate[] {
  const markers = [
    "var ytInitialData = ",
    'window["ytInitialData"] = ',
    "ytInitialData = ",
  ];

  let jsonStart = -1;
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx !== -1) {
      jsonStart = idx + marker.length;
      break;
    }
  }
  if (jsonStart === -1) return [];

  // Walk balanced braces to safely extract the JSON object
  let depth = 0;
  let inString = false;
  let escape = false;
  let endIdx = -1;

  for (let i = jsonStart; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        endIdx = i + 1;
        break;
      }
    }
  }

  if (endIdx === -1) return [];

  try {
    const data = JSON.parse(html.slice(jsonStart, endIdx)) as unknown;
    const results: YoutubeCandidate[] = [];
    collectVideoRenderers(data, results);
    return results;
  } catch {
    return [];
  }
}

async function queryYoutubeCandidates(
  query: string,
  fetchImpl: typeof fetch,
): Promise<YoutubeCandidate[]> {
  const url = "https://www.youtube.com/youtubei/v1/search?prettyPrint=false";
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "WEB",
            clientVersion: "2.20250101.00.00",
            hl: "en",
            gl: "US",
          },
        },
        query,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as unknown;
    const results: YoutubeCandidate[] = [];
    collectVideoRenderers(data, results);
    return results;
  } catch {
    return [];
  }
}

async function fetchYoutubeVideoDescription(
  videoId: string,
  fetchImpl: typeof fetch,
): Promise<string> {
  try {
    const res = await fetchImpl(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "WEB",
              clientVersion: "2.20250101.00.00",
              hl: "en",
              gl: "US",
            },
          },
          videoId,
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return "";
    const data = (await res.json()) as {
      videoDetails?: { shortDescription?: string };
    };
    return data.videoDetails?.shortDescription ?? "";
  } catch {
    return "";
  }
}

export async function searchYoutubeTrailer(
  film: NormalizedFilm,
  fetchImpl: typeof fetch = fetch,
): Promise<TrailerInfo | null> {
  const isLegacy = film.sections.some((s) => s.toLowerCase() === "legacy");
  const directorHint = film.creatorNames[0] ?? "";
  const primaryQuery = isLegacy && film.year
    ? `"${film.name}" ${film.year} official trailer`
    : `"${film.name}" ${directorHint} official trailer OR teaser`.trim();

  let candidates = await queryYoutubeCandidates(primaryQuery, fetchImpl);

  const scoreAndVerify = async (
    list: YoutubeCandidate[],
  ): Promise<TrailerInfo | null> => {
    const scored = list
      .map((candidate) => ({
        candidate,
        score: scoreYoutubeCandidate(candidate, film),
      }))
      .filter((entry) => entry.score >= 70)
      .sort((a, b) => b.score - a.score);

    for (const { candidate } of scored.slice(0, 3)) {
      const snippetOk = isDescriptionCorroborated(
        candidate.snippet ?? "",
        candidate.title,
        candidate.channel ?? "",
        film,
      );
      const fullDesc = snippetOk
        ? ""
        : await fetchYoutubeVideoDescription(candidate.videoId, fetchImpl);

      if (
        snippetOk ||
        isDescriptionCorroborated(
          fullDesc,
          candidate.title,
          candidate.channel ?? "",
          film,
        )
      ) {
        return {
          url: `https://www.youtube.com/watch?v=${candidate.videoId}`,
          embedUrl: `https://www.youtube-nocookie.com/embed/${candidate.videoId}?rel=0`,
          provider: "youtube",
          title: candidate.title,
          source: "youtube",
        };
      }
    }
    return null;
  };

  const primaryHit = await scoreAndVerify(candidates);
  if (primaryHit) return primaryHit;

  // Secondary fallback without director name and including Date Announcement / festival clips
  if (!isLegacy) {
    const fallbackCandidates = await queryYoutubeCandidates(
      `"${film.name}" trailer OR teaser OR "date announcement" OR clip`,
      fetchImpl,
    );
    const seenIds = new Set(candidates.map((c) => c.videoId));
    const fresh = fallbackCandidates.filter((c) => !seenIds.has(c.videoId));
    if (fresh.length > 0) {
      return scoreAndVerify(fresh);
    }
  } else if (film.year) {
    // Legacy fallback without year (catches +1 year theatrical trailers like 2001 vs 2002)
    const fallbackCandidates = await queryYoutubeCandidates(
      `"${film.name}" ${directorHint} official trailer`.trim(),
      fetchImpl,
    );
    const seenIds = new Set(candidates.map((c) => c.videoId));
    const fresh = fallbackCandidates.filter((c) => !seenIds.has(c.videoId));
    if (fresh.length > 0) {
      return scoreAndVerify(fresh);
    }
  }

  return null;
}

/**
 * Matches an official Sundance Institute "Meet the Artist 2027" clip for a specific film.
 * Strictly requires channel "Sundance Institute" and an exact normalized quoted title match.
 */
export function matchMeetTheArtistCandidate(
  candidate: YoutubeCandidate,
  film: NormalizedFilm,
): MeetTheArtistVideo | null {
  if (!/^[A-Za-z0-9_-]{11}$/.test(candidate.videoId)) return null;
  const chNorm = normalizeWords(candidate.channel ?? "");
  if (chNorm !== "sundance institute" && chNorm !== "sundance film festival") {
    return null;
  }

  const rawTitle = candidate.title.trim();
  if (!/meet\s+the\s+artist\s+2027/i.test(rawTitle)) return null;

  const filmNorm = normalizeWords(film.name);
  if (!filmNorm) return null;

  // Sundance titles follow: `Meet the Artist 2027: <Name> on “<Film Title>”`
  const quotedMatch = rawTitle.match(/on\s+[“"']([^”"']+)[”"']/i);
  const extracted = quotedMatch ? normalizeWords(quotedMatch[1]) : "";
  const matched =
    extracted === filmNorm ||
    (extracted.length >= 6 &&
      filmNorm.length >= 6 &&
      (extracted.startsWith(filmNorm) || filmNorm.startsWith(extracted)));

  if (!matched) return null;

  return {
    url: `https://www.youtube.com/watch?v=${candidate.videoId}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${candidate.videoId}?rel=0`,
    title: rawTitle,
    ...(candidate.duration ? { duration: candidate.duration } : {}),
  };
}

export async function searchMeetTheArtist(
  film: NormalizedFilm,
  fetchImpl: typeof fetch = fetch,
): Promise<MeetTheArtistVideo | null> {
  const candidates = await queryYoutubeCandidates(
    `"Meet the Artist 2027" "${film.name}"`,
    fetchImpl,
  );
  for (const candidate of candidates) {
    const match = matchMeetTheArtistCandidate(candidate, film);
    if (match) return match;
  }
  return null;
}

/**
 * Finds an official trailer for a director's previous film ("Director's Vibe Check")
 * using trusted studio/aggregator channels + title boundary + director/year verification.
 */
export async function searchDirectorWorkTrailer(
  work: DirectorWork,
  directorName: string,
  fetchImpl: typeof fetch = fetch,
): Promise<TrailerInfo | null> {
  const query = `"${work.title}" ${work.year ?? ""} ${directorName} official trailer`.trim();
  const candidates = await queryYoutubeCandidates(query, fetchImpl);
  if (candidates.length === 0) return null;

  // Treat the prior work as a Legacy-style film (older upload dates allowed, year checked if present)
  const syntheticFilm: NormalizedFilm = {
    id: "vibe",
    name: work.title,
    url: "",
    sections: ["Legacy"],
    category: "feature",
    formats: ["Film", "Feature"],
    genres: [],
    interests: [],
    accessibility: [],
    runtime: 100,
    country: "",
    language: "",
    year: work.year ?? "",
    availableOnline: false,
    creatorRole: "Director",
    creatorNames: [directorName],
    cast: [],
    additionalCast: [],
    keyCrew: [],
    shortDescription: "",
    fullDescription: "",
    stillImage: "",
    stillImages: [],
    rawTrailerUrl: "",
  };

  const scored = candidates
    .map((candidate) => ({
      candidate,
      score: scoreYoutubeCandidate(candidate, syntheticFilm),
    }))
    .filter((entry) => entry.score >= 70)
    .sort((a, b) => b.score - a.score);

  for (const { candidate } of scored.slice(0, 2)) {
    const snippetOk = isDescriptionCorroborated(
      candidate.snippet ?? "",
      candidate.title,
      candidate.channel ?? "",
      syntheticFilm,
    );
    const fullDesc = snippetOk
      ? ""
      : await fetchYoutubeVideoDescription(candidate.videoId, fetchImpl);

    if (
      snippetOk ||
      isDescriptionCorroborated(
        fullDesc,
        candidate.title,
        candidate.channel ?? "",
        syntheticFilm,
      )
    ) {
      return {
        url: `https://www.youtube.com/watch?v=${candidate.videoId}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${candidate.videoId}?rel=0`,
        provider: "youtube",
        title: candidate.title,
        source: "youtube",
      };
    }
  }

  return null;
}

import type { TrailerInfo } from "../../src/types/film.ts";
import type { NormalizedFilm } from "./types.ts";

export interface YoutubeCandidate {
  videoId: string;
  title: string;
  channel?: string;
}

const BANNED_TITLE_RE =
  /\b(reaction|review|explained|breakdown|full movie|soundtrack|ost|podcast|interview|red carpet|press conference|recap|parody|gameplay|lyrics|karaoke|audition|unboxing|release\s+date|cast\s*and\s*crew|cast\s*&\s*crew|castandcrew|concept\s+trailer|fan\s+trailer|fan\s+made|everything\s+we\s+know)\b/i;

const TRAILER_KEYWORD_RE = /\b(official\s+trailer|official\s+teaser|trailer|teaser|first\s+look|official\s+clip)\b/i;

const OLD_YEAR_RE = /\b(19\d{2}|200\d|201\d|202[0-4])\b/;

function normalizeWords(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasTitleMatch(videoTitleNorm: string, filmTitleNorm: string): boolean {
  if (!filmTitleNorm) return false;
  // Require word-boundary match of full normalized film title
  const re = new RegExp(`(^|\\s)${escapeRegExp(filmTitleNorm)}($|\\s)`);
  if (!re.test(videoTitleNorm)) return false;

  // For single-word titles (e.g. "Dennis", "bags"), reject well-known multi-word titles like "Dennis the Menace"
  const filmWords = filmTitleNorm.split(" ").filter(Boolean);
  if (filmWords.length === 1) {
    const trailingPhrase = new RegExp(
      `(^|\\s)${escapeRegExp(filmTitleNorm)}\\s+(the|of|in|and|to|a|an)\\s+[a-z0-9]+`,
    );
    if (trailingPhrase.test(videoTitleNorm)) {
      return false;
    }
  }
  return true;
}

export function scoreYoutubeCandidate(
  candidate: YoutubeCandidate,
  film: NormalizedFilm,
): number {
  const rawTitle = candidate.title.trim();
  if (!rawTitle || !/^[A-Za-z0-9_-]{11}$/.test(candidate.videoId)) return 0;
  if (BANNED_TITLE_RE.test(rawTitle)) return 0;

  const titleNorm = normalizeWords(rawTitle);
  const channelNorm = normalizeWords(candidate.channel ?? "");
  const filmTitleNorm = normalizeWords(film.name);

  if (!hasTitleMatch(titleNorm, filmTitleNorm)) return 0;
  if (OLD_YEAR_RE.test(rawTitle)) return 0;

  let score = 35;

  if (TRAILER_KEYWORD_RE.test(rawTitle)) {
    score += 25;
  } else {
    return 0;
  }

  let corroborated = false;
  const combined = `${titleNorm} ${channelNorm}`;

  if (/\bsundance\b/.test(combined)) {
    score += 25;
    corroborated = true;
  }
  if (/\b202[67]\b/.test(rawTitle)) {
    score += 15;
    corroborated = true;
  }

  const creatorSurnames = film.creatorNames
    .map((n) => normalizeWords(n).split(" ").at(-1) ?? "")
    .filter((s) => s.length >= 4);
  if (creatorSurnames.some((s) => combined.includes(s))) {
    score += 20;
    corroborated = true;
  }

  const castSurnames = film.cast
    .slice(0, 3)
    .map((n) => normalizeWords(n).split(" ").at(-1) ?? "")
    .filter((s) => s.length >= 4);
  if (castSurnames.some((s) => combined.includes(s))) {
    score += 15;
    corroborated = true;
  }

  if (
    /\b(sundance|a24|neon|searchlight|mubi|ifc|sony pictures classics|netflix|hbo|focus features|magnolia|rottentomatoes)\b/.test(
      channelNorm,
    )
  ) {
    score += 10;
  }

  // Must have at least one corroborating signal beyond title + "trailer"
  if (!corroborated) return Math.min(score, 60);

  return Math.min(100, score);
}

function collectVideoRenderers(
  node: unknown,
  out: YoutubeCandidate[],
  depth = 0,
): void {
  if (!node || typeof node !== "object" || depth > 20 || out.length >= 15) {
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
    const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
    const title =
      titleObj?.runs?.map((r) => r.text ?? "").join("") ??
      titleObj?.simpleText ??
      "";
    const ownerObj = vr.ownerText as { runs?: Array<{ text?: string }> } | undefined;
    const channel = ownerObj?.runs?.map((r) => r.text ?? "").join("") ?? "";
    if (videoId && title) {
      out.push({ videoId, title, channel });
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

export async function searchYoutubeTrailer(
  film: NormalizedFilm,
  fetchImpl: typeof fetch = fetch,
): Promise<TrailerInfo | null> {
  const directorHint = film.creatorNames[0] ?? "";
  const query = `"${film.name}" ${directorHint} Sundance trailer`.trim();
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

  try {
    const res = await fetchImpl(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;

    const html = await res.text();
    const candidates = parseYoutubeInitialData(html);

    let best: { candidate: YoutubeCandidate; score: number } | null = null;
    for (const candidate of candidates) {
      const score = scoreYoutubeCandidate(candidate, film);
      if (score >= 70 && (!best || score > best.score)) {
        best = { candidate, score };
      }
    }

    if (!best) return null;
    return {
      url: `https://www.youtube.com/watch?v=${best.candidate.videoId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${best.candidate.videoId}?rel=0`,
      provider: "youtube",
      title: best.candidate.title,
      source: "youtube",
    };
  } catch {
    return null;
  }
}

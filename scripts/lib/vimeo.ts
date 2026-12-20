import type { TrailerInfo } from "../../src/types/film.ts";
import type { NormalizedFilm } from "./types.ts";
import { hasExactFilmTitleBoundary, isDescriptionCorroborated } from "./youtube.ts";

export interface VimeoOembed {
  video_id?: number;
  title?: string;
  author_name?: string;
  description?: string;
  duration?: number;
  upload_date?: string;
}

const VIMEO_TRAILER_RE =
  /\b(official\s+trailer|official\s+teaser|teaser\s+trailer|trailer|teaser|first\s+look|bande[- ]annonce|tr[aá]iler)\b/i;

const VIMEO_BANNED_RE =
  /\b(reaction|review|explained|full\s+movie|interview|q&a|behind\s+the\s+scenes|making\s+of|reel|showreel|soundtrack|music\s+video|book\s+trailer|concept\s+trailer|fan\s+trailer)\b/i;

function normalizeAscii(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function extractVimeoSearchResults(
  ddgHtml: string,
): Array<{ id: string; snippet: string }> {
  const results: Array<{ id: string; snippet: string }> = [];
  const seen = new Set<string>();

  // Parse result blocks from html.duckduckgo.com
  const idMatches = [...ddgHtml.matchAll(/vimeo\.com(?:%2F|\/)(\d{7,11})/g)];
  for (const m of idMatches) {
    const id = m[1];
    if (seen.has(id)) continue;
    seen.add(id);

    const start = Math.max(0, (m.index ?? 0) - 200);
    const end = Math.min(ddgHtml.length, (m.index ?? 0) + 700);
    const rawChunk = ddgHtml
      .slice(start, end)
      .replace(/<[^>]+>/g, " ")
      .replace(/&quot;/g, '"')
      .replace(/&#x27;|&apos;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
    results.push({ id, snippet: rawChunk });
    if (results.length >= 4) break;
  }
  return results;
}

export function verifyVimeoOembed(
  oembed: VimeoOembed,
  searchSnippet: string,
  film: NormalizedFilm,
): boolean {
  const title = (oembed.title ?? "").trim();
  if (!title) return false;
  if (VIMEO_BANNED_RE.test(title)) return false;
  if (!VIMEO_TRAILER_RE.test(title)) return false;
  if (!hasExactFilmTitleBoundary(title, film.name)) return false;

  // Trailer/teaser runtime sanity check: 20s to 5 minutes
  const duration = Number(oembed.duration ?? 0);
  if (duration < 20 || duration > 300) return false;

  const isLegacy = film.sections.some((s) => s.toLowerCase() === "legacy");
  const uploadYear = Number((oembed.upload_date ?? "").slice(0, 4));
  if (!isLegacy && uploadYear > 0 && uploadYear < 2025) {
    return false;
  }

  const combinedDesc = `${oembed.description ?? ""} ${searchSnippet}`.trim();
  if (
    isDescriptionCorroborated(
      combinedDesc,
      title,
      oembed.author_name ?? "",
      film,
    )
  ) {
    return true;
  }

  // Secondary corroboration for Vimeo uploads from production companies or matching key crew
  const combinedNorm = normalizeAscii(
    `${title} ${oembed.author_name ?? ""} ${combinedDesc}`,
  );
  const crewTokens = film.keyCrew
    .flatMap((c) => c.names)
    .flatMap((n) => normalizeAscii(n).split(" ").slice(-1))
    .filter((t) => t.length >= 4);
  if (crewTokens.some((t) => new RegExp(`(^|\\s)${t}($|\\s)`).test(combinedNorm))) {
    return true;
  }

  return false;
}

export interface VimeoSearchContext {
  rateLimited: boolean;
}

export async function searchVimeoTrailer(
  film: NormalizedFilm,
  fetchImpl: typeof fetch = fetch,
  ctx: VimeoSearchContext = { rateLimited: false },
): Promise<TrailerInfo | null> {
  if (ctx.rateLimited) return null;

  const directorHint = film.creatorNames[0] ?? "";
  const query = `site:vimeo.com "${film.name}" ${directorHint} trailer OR teaser`.trim();
  const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;

  try {
    const ddgRes = await fetchImpl(ddgUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(9000),
    });

    if (ddgRes.status === 202 || ddgRes.status === 429 || ddgRes.status === 403) {
      ctx.rateLimited = true;
      return null;
    }
    if (!ddgRes.ok) return null;

    const html = await ddgRes.text();
    if (/captcha|anomaly-modal|bot\s+detected/i.test(html)) {
      ctx.rateLimited = true;
      return null;
    }

    const candidates = extractVimeoSearchResults(html);
    for (const cand of candidates.slice(0, 2)) {
      const oembedUrl = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(
        `https://vimeo.com/${cand.id}`,
      )}`;
      const oeRes = await fetchImpl(oembedUrl, {
        headers: {
          "User-Agent": "Sungaze/1.0 (Sundance 2027 Explorer)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!oeRes.ok) continue;
      const oembed = (await oeRes.json()) as VimeoOembed;
      if (verifyVimeoOembed(oembed, cand.snippet, film)) {
        return {
          url: `https://vimeo.com/${cand.id}`,
          embedUrl: `https://player.vimeo.com/video/${cand.id}`,
          provider: "vimeo",
          title: oembed.title,
          source: "vimeo",
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}

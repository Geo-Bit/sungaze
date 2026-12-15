import type { EnrichedFilm, FilmReview, ReviewStatus } from "../types/film.ts";

export const MAX_SAFE_URL_LENGTH = 3500;

const STATUS_TO_CODE: Record<ReviewStatus, string> = {
  must_see: "m",
  interested: "i",
  pass: "p",
  roulette: "r",
};

const CODE_TO_STATUS: Record<string, ReviewStatus> = {
  m: "must_see",
  i: "interested",
  p: "pass",
  r: "roulette",
};

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(encoded: string): string {
  const padded =
    encoded.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (encoded.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeShareHash(reviews: Record<string, FilmReview>): {
  hash: string;
  tooLong: boolean;
} {
  // Compact tuple array: [filmId, statusCode, optionalNote]
  const tuples: Array<[string, string] | [string, string, string]> = [];
  for (const [id, rev] of Object.entries(reviews)) {
    const code = STATUS_TO_CODE[rev.status];
    if (!code) continue;
    const note = rev.note?.trim();
    tuples.push(note ? [id, code, note] : [id, code]);
  }
  const encoded = toBase64Url(JSON.stringify({ v: 1, r: tuples }));
  const hash = `#s=${encoded}`;
  return { hash, tooLong: hash.length > MAX_SAFE_URL_LENGTH };
}

export function decodeShareHash(
  hash: string,
  validFilmIds: Set<string>,
): Record<string, FilmReview> | null {
  if (!hash || !hash.startsWith("#s=")) return null;
  const payload = hash.slice(3).trim();
  if (!payload) return null;

  try {
    const parsed = JSON.parse(fromBase64Url(payload)) as {
      v?: number;
      r?: unknown[];
    };
    if (parsed.v !== 1 || !Array.isArray(parsed.r)) return null;

    const now = new Date().toISOString();
    const out: Record<string, FilmReview> = {};
    for (const item of parsed.r) {
      if (!Array.isArray(item) || item.length < 2) continue;
      const [id, code, note] = item;
      if (typeof id !== "string" || !validFilmIds.has(id)) continue;
      const status = typeof code === "string" ? CODE_TO_STATUS[code] : undefined;
      if (!status) continue;
      const cleanNote = typeof note === "string" && note.trim() ? note.trim() : undefined;
      out[id] = {
        status,
        ...(cleanNote ? { note: cleanNote } : {}),
        updatedAt: now,
      };
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

export function formatShortlistText(
  films: EnrichedFilm[],
  reviews: Record<string, FilmReview>,
): string {
  const byStatus = (target: ReviewStatus) =>
    films.filter((f) => reviews[f.id]?.status === target);

  const mustSee = byStatus("must_see");
  const interested = byStatus("interested");
  const roulette = byStatus("roulette");

  const lines: string[] = ["SUNGAZE · Sundance 2027 Shortlist", ""];

  if (mustSee.length > 0) {
    lines.push(`★ Must See (${mustSee.length})`);
    for (const film of mustSee) {
      const note = reviews[film.id]?.note;
      const dir = film.directors.map((d) => d.name).join(", ");
      lines.push(
        `- ${film.name} (${film.sections[0] ?? "Sundance"}, ${film.runtime}m${dir ? ` · ${dir}` : ""})${note ? ` — "${note}"` : ""}`,
      );
      if (film.url) lines.push(`  ${film.url}`);
    }
    lines.push("");
  }

  if (interested.length > 0) {
    lines.push(`✓ Interested (${interested.length})`);
    for (const film of interested) {
      const note = reviews[film.id]?.note;
      lines.push(
        `- ${film.name} (${film.sections[0] ?? "Sundance"}, ${film.runtime}m)${note ? ` — "${note}"` : ""}`,
      );
    }
    lines.push("");
  }

  if (roulette.length > 0) {
    lines.push(`🎲 Blind Roulette — No Spoilers (${roulette.length})`);
    for (const film of roulette) {
      const note = reviews[film.id]?.note;
      // Intentionally omit synopsis, director, cast, and trailer to preserve blind watch
      lines.push(
        `- ${film.name} (${film.sections[0] ?? "Sundance"}, ${film.runtime}m, ${film.country || "TBA"})${note ? ` — "${note}"` : ""}`,
      );
    }
    lines.push("");
  }

  if (mustSee.length === 0 && interested.length === 0 && roulette.length === 0) {
    lines.push("No picks flagged yet.");
  }

  return lines.join("\n").trim();
}

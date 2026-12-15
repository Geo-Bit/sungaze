import type { DirectorWork } from "../../src/types/film.ts";

const USER_AGENT = "Sungaze/1.0 (https://github.com/sungaze; Sundance 2027 Explorer)";

function looksLikeFilmmaker(description: string | undefined): boolean {
  if (!description) return true;
  return /director|filmmaker|screenwriter|producer|actor|actress|documentarian|artist|comedian|writer|animator|cinematographer|journalist/i.test(
    description,
  );
}

export async function fetchWikidataDirectorWorks(
  name: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DirectorWork[]> {
  const cleaned = name.trim();
  if (!cleaned) return [];

  try {
    const searchUrl =
      "https://www.wikidata.org/w/api.php?" +
      new URLSearchParams({
        action: "wbsearchentities",
        search: cleaned,
        language: "en",
        format: "json",
        limit: "5",
      }).toString();

    const searchRes = await fetchImpl(searchUrl, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!searchRes.ok) return [];

    const searchJson = (await searchRes.json()) as {
      search?: Array<{ id: string; label?: string; description?: string }>;
    };
    const entities = searchJson.search ?? [];
    const person =
      entities.find(
        (e) =>
          (e.label ?? "").toLowerCase() === cleaned.toLowerCase() &&
          looksLikeFilmmaker(e.description),
      ) ?? entities.find((e) => looksLikeFilmmaker(e.description));

    if (!person?.id || !/^Q\d+$/.test(person.id)) return [];

    const sparql = `
      SELECT ?filmLabel (MIN(YEAR(?date)) AS ?year) (SAMPLE(?links) AS ?sitelinks) WHERE {
        ?film wdt:P57 wd:${person.id} .
        OPTIONAL { ?film wdt:P577 ?date . }
        OPTIONAL { ?film wikibase:sitelinks ?links . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
      }
      GROUP BY ?film ?filmLabel
      ORDER BY DESC(?sitelinks) DESC(?year)
      LIMIT 8
    `;

    const sparqlUrl =
      "https://query.wikidata.org/sparql?" +
      new URLSearchParams({ query: sparql, format: "json" }).toString();

    const sparqlRes = await fetchImpl(sparqlUrl, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/sparql-results+json",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!sparqlRes.ok) return [];

    const sparqlJson = (await sparqlRes.json()) as {
      results?: {
        bindings?: Array<{
          filmLabel?: { value: string };
          year?: { value: string };
        }>;
      };
    };

    const bindings = sparqlJson.results?.bindings ?? [];
    const seen = new Set<string>();
    const works: DirectorWork[] = [];

    for (const row of bindings) {
      const title = row.filmLabel?.value?.trim() ?? "";
      if (!title || /^Q\d+$/.test(title)) continue;
      const year = row.year?.value?.trim();
      const yearNum = year ? Number(year) : 0;
      if (yearNum >= 2027) continue;

      const key = title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      works.push({
        title,
        ...(year && /^\d{4}$/.test(year) ? { year } : {}),
      });
      if (works.length >= 3) break;
    }

    return works;
  } catch {
    return [];
  }
}

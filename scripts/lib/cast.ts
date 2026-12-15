const USER_AGENT =
  "Sungaze/1.0 (https://github.com/Geo-Bit/sungaze; Sundance 2027 Explorer)";

const PERFORMER_DESC_RE =
  /\b(actor|actress|comedian|singer|musician|rapper|filmmaker|director|performer|writer|artist|model|entertainer|playwright|screenwriter|producer|presenter|voice|television|film|theatre|theater|stage|broadway)\b/i;

export interface CastProfileResult {
  imageUrl?: string;
  knownFor?: string;
}

export function looksLikePerformer(description: string | undefined): boolean {
  if (!description) return false;
  return PERFORMER_DESC_RE.test(description);
}

/**
 * Fetches cast portrait thumbnails and top "Known For" film/TV credit in batches
 * using Wikipedia's free pageimages API + Wikidata SPARQL (zero API keys required).
 */
export async function fetchWikipediaCastProfiles(
  names: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<Record<string, CastProfileResult>> {
  const unique = Array.from(
    new Set(names.map((n) => n.trim()).filter((n) => n.length >= 2)),
  );
  const results: Record<string, CastProfileResult> = {};
  if (unique.length === 0) return results;

  const CHUNK_SIZE = 30;
  for (let i = 0; i < unique.length; i += CHUNK_SIZE) {
    const chunk = unique.slice(i, i + CHUNK_SIZE);
    const qidToKeys = new Map<string, string[]>();

    try {
      const wikiUrl =
        "https://en.wikipedia.org/w/api.php?" +
        new URLSearchParams({
          action: "query",
          titles: chunk.join("|"),
          prop: "pageimages|pageprops|description",
          piprop: "thumbnail",
          pithumbsize: "240",
          ppprop: "wikibase_item",
          format: "json",
          redirects: "1",
        }).toString();

      const res = await fetchImpl(wikiUrl, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) continue;

      const json = (await res.json()) as {
        query?: {
          normalized?: Array<{ from: string; to: string }>;
          redirects?: Array<{ from: string; to: string }>;
          pages?: Record<
            string,
            {
              missing?: string;
              title?: string;
              description?: string;
              thumbnail?: { source?: string };
              pageprops?: { wikibase_item?: string };
            }
          >;
        };
      };

      // Map original input names through Wikipedia normalization + redirects to resolved page title
      const normMap = new Map<string, string>();
      for (const n of json.query?.normalized ?? []) normMap.set(n.from, n.to);
      const redirMap = new Map<string, string>();
      for (const r of json.query?.redirects ?? []) redirMap.set(r.from, r.to);

      const pageByTitle = new Map<
        string,
        { description?: string; thumb?: string; qid?: string }
      >();
      for (const page of Object.values(json.query?.pages ?? {})) {
        if (!page.title || page.missing !== undefined) continue;
        pageByTitle.set(page.title, {
          description: page.description,
          thumb: page.thumbnail?.source,
          qid: page.pageprops?.wikibase_item,
        });
      }

      for (const orig of chunk) {
        const normalized = normMap.get(orig) ?? orig;
        const resolvedTitle = redirMap.get(normalized) ?? normalized;
        const page = pageByTitle.get(resolvedTitle);
        if (!page || !looksLikePerformer(page.description)) continue;

        const key = orig.toLowerCase();
        results[key] = {
          ...(page.thumb ? { imageUrl: page.thumb } : {}),
        };
        if (page.qid && /^Q\d+$/.test(page.qid)) {
          const existing = qidToKeys.get(page.qid) ?? [];
          existing.push(key);
          qidToKeys.set(page.qid, existing);
        }
      }
    } catch {
      continue;
    }

    if (qidToKeys.size === 0) continue;

    // Single batched Wikidata SPARQL query for top "Known For" film/TV work per QID
    try {
      const values = Array.from(qidToKeys.keys())
        .map((q) => `wd:${q}`)
        .join(" ");
      const sparql = `
        SELECT ?actor ?workLabel ?sitelinks WHERE {
          VALUES ?actor { ${values} }
          ?work wdt:P161 ?actor .
          ?work wdt:P31/wdt:P279* ?type .
          VALUES ?type { wd:Q11424 wd:Q5398426 }
          ?work wikibase:sitelinks ?sitelinks .
          FILTER(?sitelinks >= 10)
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
        }
        ORDER BY ?actor DESC(?sitelinks)
      `;
      const spUrl =
        "https://query.wikidata.org/sparql?" +
        new URLSearchParams({ query: sparql, format: "json" }).toString();

      const spRes = await fetchImpl(spUrl, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/sparql-results+json",
        },
        signal: AbortSignal.timeout(12000),
      });
      if (!spRes.ok) continue;

      const spJson = (await spRes.json()) as {
        results?: {
          bindings?: Array<{
            actor?: { value: string };
            workLabel?: { value: string };
          }>;
        };
      };

      const assigned = new Set<string>();
      for (const row of spJson.results?.bindings ?? []) {
        const qid = row.actor?.value?.split("/").pop() ?? "";
        const label = row.workLabel?.value?.trim() ?? "";
        if (!qid || !label || /^Q\d+$/.test(label) || assigned.has(qid)) continue;
        assigned.add(qid);
        for (const key of qidToKeys.get(qid) ?? []) {
          results[key] = { ...(results[key] ?? {}), knownFor: label };
        }
      }
    } catch {
      // Portraits still preserved even if SPARQL times out
    }
  }

  return results;
}

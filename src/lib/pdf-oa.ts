// An open-access copy of a paper whose publisher refused our fetch (9 Dec 2026).
//
// Publisher sites (journals, preprint servers behind a CDN) are the commonest bot walls in front of /pdf/text. When the
// blocked URL names a DOI, OpenAlex (CC0, the same source /arxiv/search reads) lists every place that paper is legally
// hosted: author repositories, PubMed Central, arXiv, university archives. Those copies are tried in turn, hosts other
// than the one that refused us first, and the answer says which copy it read. Nothing is spoofed or bypassed.
import { fetchFile } from "./fetch";
import { API_UA } from "./outbound-ua";

/** The DOI in a URL (https://doi.org/10.1/x, a publisher's /doi/10.1/x path, or a query), lower-cased; or null. */
export function doiOf(url: string): string | null {
  let s = url;
  try { s = decodeURIComponent(url); } catch { /* keep as sent */ }
  const m = /\b(10\.\d{4,9}\/[^\s"<>?#&]+?)(?:\.pdf|\/pdf|\/full|\/epdf|\/abstract)?(?:[?#&]|$)/i.exec(s);
  return m ? m[1].replace(/[).,;]+$/, "").toLowerCase() : null;
}

interface Location { pdf_url?: string | null; is_oa?: boolean; landing_page_url?: string | null }

/** The open-access PDF links OpenAlex lists for a DOI, hosts other than `avoidHost` first. Never throws. */
export async function oaPdfLinks(doi: string, avoidHost: string, key?: string, fetcher: typeof fetch = fetch): Promise<string[]> {
  try {
    const u = new URL(`https://api.openalex.org/works/doi:${doi}`);
    u.searchParams.set("select", "best_oa_location,locations");
    if (key) u.searchParams.set("api_key", key);
    const res = await fetcher(u.toString(), { headers: { "user-agent": API_UA, accept: "application/json" }, signal: AbortSignal.timeout(6_000) } as RequestInit);
    if (!res.ok) { await res.body?.cancel().catch(() => {}); return []; }
    const w = (await res.json()) as { best_oa_location?: Location | null; locations?: Location[] };
    const all = [w.best_oa_location, ...(w.locations ?? [])].filter((l): l is Location => Boolean(l?.is_oa && l.pdf_url));
    const links = [...new Set(all.map((l) => String(l.pdf_url)))].filter((l) => /^https?:\/\//i.test(l));
    const host = (l: string) => { try { return new URL(l).hostname.replace(/^www\./, ""); } catch { return ""; } };
    const avoid = avoidHost.replace(/^www\./, "");
    return [...links.filter((l) => host(l) !== avoid), ...links.filter((l) => host(l) === avoid)].slice(0, 4);
  } catch { return []; }
}

/** The first open-access copy that is really a PDF, or null. */
export async function oaPdf(url: string, isPdf: (b: Uint8Array) => boolean, maxBytes: number, key?: string): Promise<{ bytes: Uint8Array; url: string; doi: string } | null> {
  const doi = doiOf(url);
  if (!doi) return null;
  let host = "";
  try { host = new URL(url).hostname; } catch { return null; }
  for (const link of await oaPdfLinks(doi, host, key)) {
    try {
      const file = await fetchFile(link, /^/, maxBytes, "a PDF", { cacheSeconds: 600, budgetMs: 12_000 });
      if (isPdf(file.bytes)) return { bytes: file.bytes, url: file.url ?? link, doi };
    } catch { /* the next copy */ }
  }
  return null;
}

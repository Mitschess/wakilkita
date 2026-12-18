// ============================================================
// Pengambilan ringkasan dari Wikipedia bahasa Indonesia (tanpa API key).
// Dipakai asisten untuk melengkapi data internal WakilKita.
// ============================================================

import { Source } from "@/lib/types";

const API = "https://id.wikipedia.org/w/api.php";
const REST = "https://id.wikipedia.org/api/rest_v1/page/summary/";
const HEADERS = { "User-Agent": "WakilKita/1.0 (platform literasi politik)" };
const TIMEOUT_MS = 4500;
const ONE_DAY = 60 * 60 * 24;

export interface WikiSummary {
  title: string;
  extract: string;
  description?: string;
  url: string;
  thumbnail?: string;
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: HEADERS,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate: ONE_DAY },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function wikiSummary(title: string): Promise<WikiSummary | null> {
  const data = await getJson<{
    type?: string;
    title: string;
    extract?: string;
    description?: string;
    content_urls?: { desktop?: { page?: string } };
    thumbnail?: { source?: string };
  }>(REST + encodeURIComponent(title.replace(/ /g, "_")));

  if (!data?.extract || data.type === "disambiguation") return null;
  return {
    title: data.title,
    extract: data.extract,
    description: data.description,
    url:
      data.content_urls?.desktop?.page ??
      `https://id.wikipedia.org/wiki/${encodeURIComponent(data.title.replace(/ /g, "_"))}`,
    thumbnail: data.thumbnail?.source,
  };
}

export async function wikiSearch(query: string, limit = 3): Promise<string[]> {
  const params = new URLSearchParams({
    action: "query",
    list: "search",
    srsearch: query,
    srlimit: String(limit),
    format: "json",
    utf8: "1",
  });
  const data = await getJson<{ query?: { search?: { title: string }[] } }>(
    `${API}?${params}`,
  );
  return data?.query?.search?.map((r) => r.title) ?? [];
}

export function wikiTitleFromUrl(url: string): string | null {
  const match = url.match(/id\.wikipedia\.org\/wiki\/([^?#]+)/);
  return match ? decodeURIComponent(match[1]).replace(/_/g, " ") : null;
}

export function wikiSource(summary: WikiSummary): Source {
  return {
    id: `wiki-${summary.title}`,
    name: summary.title,
    url: summary.url,
    sourceType: "other",
    publisher: "Wikipedia bahasa Indonesia",
    accessedAt: new Date().toISOString().slice(0, 10),
    reliabilityNote: "Ensiklopedia terbuka — diambil langsung saat pertanyaan diajukan.",
  };
}

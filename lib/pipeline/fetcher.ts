import "server-only";
import { createHash } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface FetchedArticleCandidate {
  title: string;
  url: string;
  canonicalUrl: string;
  summary: string;
  content: string;
  author: string | null;
  publishedAt: string | null;
  contentHash: string;
}

const TRACKING_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "fbclid",
  "gclid",
  "ref",
];

export function canonicalizeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.hash = "";
    for (const p of TRACKING_PARAMS) u.searchParams.delete(p);
    const out = u.toString();
    return out.endsWith("/") && u.pathname !== "/" ? out.slice(0, -1) : out;
  } catch {
    return rawUrl.trim();
  }
}

export function hashContent(title: string, summary: string): string {
  const normalized = `${title} ${summary}`
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  return createHash("sha256").update(normalized).digest("hex");
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html: string): string {
  return decodeXmlEntities(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pickTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? decodeXmlEntities(m[1]).trim() : "";
}

function parseIsoOrNull(raw: string): string | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function parseRssOrAtom(xml: string, baseUrl: string): FetchedArticleCandidate[] {
  const items: FetchedArticleCandidate[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const entryMatches = itemMatches.length === 0 ? (xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []) : [];
  const blocks = itemMatches.length > 0 ? itemMatches : entryMatches;

  for (const block of blocks.slice(0, 15)) {
    const rawTitle = stripTags(pickTag(block, "title"));
    let rawLink = stripTags(pickTag(block, "link"));
    if (!rawLink) {
      const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (hrefMatch) rawLink = decodeXmlEntities(hrefMatch[1]);
    }
    if (!rawTitle || !rawLink) continue;

    let absUrl = rawLink;
    try {
      absUrl = new URL(rawLink, baseUrl).toString();
    } catch {
      continue;
    }

    const rawDesc =
      pickTag(block, "content:encoded") ||
      pickTag(block, "description") ||
      pickTag(block, "summary") ||
      pickTag(block, "content");
    const summary = stripTags(rawDesc).slice(0, 1200);
    const author = stripTags(pickTag(block, "dc:creator") || pickTag(block, "author")) || null;
    const pubDate = parseIsoOrNull(
      stripTags(pickTag(block, "pubDate") || pickTag(block, "published") || pickTag(block, "updated")),
    );
    const canonicalUrl = canonicalizeUrl(absUrl);

    items.push({
      title: rawTitle.slice(0, 400),
      url: absUrl,
      canonicalUrl,
      summary,
      content: summary,
      author,
      publishedAt: pubDate,
      contentHash: hashContent(rawTitle, summary),
    });
  }

  return items;
}

export function parseHtmlArticleLinks(html: string, baseUrl: string): FetchedArticleCandidate[] {
  const items: FetchedArticleCandidate[] = [];
  const seen = new Set<string>();
  const baseHost = (() => {
    try {
      return new URL(baseUrl).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();

  const anchorRegex = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;

  while ((match = anchorRegex.exec(html)) !== null && items.length < 15) {
    const href = decodeXmlEntities(match[1]).trim();
    const text = stripTags(match[2]);
    if (!href || text.length < 28 || text.length > 260) continue;
    if (/login|register|daftar|kategori|tag|privacy|tentang|kontak/i.test(href)) continue;

    let absUrl: string;
    try {
      const u = new URL(href, baseUrl);
      if (baseHost && !u.hostname.replace(/^www\./, "").endsWith(baseHost)) continue;
      if (u.pathname === "/" || u.pathname.split("/").filter(Boolean).length < 2) continue;
      absUrl = u.toString();
    } catch {
      continue;
    }

    const canonicalUrl = canonicalizeUrl(absUrl);
    if (seen.has(canonicalUrl)) continue;
    seen.add(canonicalUrl);

    items.push({
      title: text,
      url: absUrl,
      canonicalUrl,
      summary: text,
      content: text,
      author: null,
      publishedAt: null,
      contentHash: hashContent(text, text),
    });
  }

  return items;
}

async function fetchUrlText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "WakilKita-Bot/1.0 (+https://wakilkita.id)",
      Accept: "application/rss+xml, application/xml, text/xml, text/html;q=0.9",
    },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} dari ${url}`);
  }
  return await res.text();
}

export async function runFetchForFeed(
  admin: SupabaseClient,
  feed: {
    id: string;
    news_source_id: string;
    feed_url: string;
    feed_type: string;
    news_sources?: { base_url?: string | null; name?: string | null } | null;
  },
): Promise<{
  runId: string | null;
  found: number;
  inserted: number;
  status: "success" | "partial" | "failed";
  errorMessage: string | null;
}> {
  const { data: runRow } = await admin
    .from("fetch_runs")
    .insert({ feed_id: feed.id, status: "running" })
    .select("id")
    .single();
  const runId = runRow?.id ?? null;

  let candidates: FetchedArticleCandidate[] = [];
  let errorMessage: string | null = null;
  let status: "success" | "partial" | "failed" = "success";

  try {
    const raw = await fetchUrlText(feed.feed_url);
    const looksXml = /<rss\b|<feed\b|<channel\b/i.test(raw.slice(0, 1200));
    candidates = looksXml
      ? parseRssOrAtom(raw, feed.feed_url)
      : parseHtmlArticleLinks(raw, feed.feed_url);

    // Fallback ke base_url jika feed RSS kosong atau diblokir
    if (candidates.length === 0 && feed.news_sources?.base_url && feed.news_sources.base_url !== feed.feed_url) {
      const html = await fetchUrlText(feed.news_sources.base_url);
      candidates = parseHtmlArticleLinks(html, feed.news_sources.base_url);
      if (candidates.length > 0) status = "partial";
    }
  } catch (err) {
    // Coba fallback ke base_url bila feed_url gagal
    const fallbackUrl = feed.news_sources?.base_url;
    if (fallbackUrl && fallbackUrl !== feed.feed_url) {
      try {
        const html = await fetchUrlText(fallbackUrl);
        candidates = parseHtmlArticleLinks(html, fallbackUrl);
        status = candidates.length > 0 ? "partial" : "failed";
        if (candidates.length === 0) {
          errorMessage = err instanceof Error ? err.message : "Feed & fallback portal kosong.";
        }
      } catch (err2) {
        status = "failed";
        errorMessage = err2 instanceof Error ? err2.message : "Gagal mengambil feed.";
      }
    } else {
      status = "failed";
      errorMessage = err instanceof Error ? err.message : "Gagal mengambil feed.";
    }
  }

  let inserted = 0;
  if (candidates.length > 0) {
    const canonicalList = candidates.map((c) => c.canonicalUrl);
    const hashList = candidates.map((c) => c.contentHash);

    const [{ data: existingByUrl }, { data: existingByHash }] = await Promise.all([
      admin.from("news_articles").select("canonical_url").in("canonical_url", canonicalList),
      admin.from("news_articles").select("content_hash").in("content_hash", hashList),
    ]);

    const seenUrls = new Set((existingByUrl ?? []).map((r) => r.canonical_url));
    const seenHashes = new Set((existingByHash ?? []).map((r) => r.content_hash));

    const toInsert = candidates
      .filter((c) => !seenUrls.has(c.canonicalUrl) && !seenHashes.has(c.contentHash))
      .map((c) => {
        seenUrls.add(c.canonicalUrl);
        seenHashes.add(c.contentHash);
        return {
          news_source_id: feed.news_source_id,
          feed_id: feed.id,
          title: c.title,
          url: c.url,
          canonical_url: c.canonicalUrl,
          content: c.content,
          summary: c.summary,
          author: c.author,
          published_at: c.publishedAt,
          content_hash: c.contentHash,
          language: "id",
          processing_status: "fetched",
          is_published: false,
        };
      });

    if (toInsert.length > 0) {
      const { data: insData, error: insErr } = await admin
        .from("news_articles")
        .insert(toInsert)
        .select("id");
      if (!insErr && insData) {
        inserted = insData.length;
      } else if (insErr) {
        status = "partial";
        errorMessage = insErr.message;
      }
    }
  }

  const nowIso = new Date().toISOString();
  if (runId) {
    await admin
      .from("fetch_runs")
      .update({
        finished_at: nowIso,
        status,
        articles_found: candidates.length,
        articles_inserted: inserted,
        error_message: errorMessage,
      })
      .eq("id", runId);
  }

  await admin
    .from("source_feeds")
    .update({
      last_fetched_at: nowIso,
      last_fetch_status: status === "failed" ? `failed: ${errorMessage ?? "error"}` : `${status} (+${inserted})`,
    })
    .eq("id", feed.id);

  return {
    runId,
    found: candidates.length,
    inserted,
    status,
    errorMessage,
  };
}

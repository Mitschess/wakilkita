import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type FetchedArticleCandidate,
  canonicalizeUrl,
  hashContent,
  isAllowedByRobotsTxt,
  parseOfficialPortalHtml,
  parseRssOrAtom,
  parseSitemapXml,
} from "./parsers";

export {
  type FetchedArticleCandidate,
  canonicalizeUrl,
  hashContent,
  isAllowedByRobotsTxt,
  parseOfficialPortalHtml,
  parseRssOrAtom,
  parseSitemapXml,
};

async function fetchUrlWithRetry(url: string, maxAttempts = 3): Promise<string> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "WakilKita-Bot/1.0 (+https://wakilkita.id)",
          Accept: "application/rss+xml, application/xml, text/xml, text/html;q=0.9",
        },
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} dari ${url}`);
        // Jangan retry untuk 403/404/410
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          throw err;
        }
        lastError = err;
      } else {
        return await res.text();
      }
    } catch (err) {
      lastError = err;
    }
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Gagal mengambil ${url}`);
}

async function isRobotsAllowed(url: string): Promise<{ allowed: boolean; reason?: string }> {
  try {
    const u = new URL(url);
    const robotsUrl = `${u.origin}/robots.txt`;
    const res = await fetch(robotsUrl, {
      headers: { "User-Agent": "WakilKita-Bot/1.0 (+https://wakilkita.id)" },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!res.ok) return { allowed: true };
    const body = await res.text();
    const ok = isAllowedByRobotsTxt(body, u.pathname + u.search);
    return ok ? { allowed: true } : { allowed: false, reason: `Diblokir oleh robots.txt (${u.pathname})` };
  } catch {
    return { allowed: true };
  }
}

function parseByFeedType(raw: string, feedUrl: string, feedType: string): FetchedArticleCandidate[] {
  const head = raw.slice(0, 1200);
  if (/<urlset\b/i.test(head)) return parseSitemapXml(raw, feedUrl);
  if (/<rss\b|<feed\b|<channel\b/i.test(head)) return parseRssOrAtom(raw, feedUrl);
  if (feedType === "official_portal" || /dpr\.go\.id|kpu\.go\.id/i.test(feedUrl)) {
    return parseOfficialPortalHtml(raw, feedUrl);
  }
  return parseOfficialPortalHtml(raw, feedUrl);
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

  const robots = await isRobotsAllowed(feed.feed_url);
  if (!robots.allowed) {
    status = "failed";
    errorMessage = robots.reason ?? "Ditolak oleh robots.txt sumber.";
  } else {
    try {
      const raw = await fetchUrlWithRetry(feed.feed_url, 3);
      candidates = parseByFeedType(raw, feed.feed_url, feed.feed_type);

      // Untuk official_portal DPR/KPU: jika halaman HTML utama memakai client rendering & kosong, coba /sitemap.xml
      if (candidates.length === 0 && feed.feed_type === "official_portal") {
        const origin = new URL(feed.feed_url).origin;
        try {
          const sitemapXml = await fetchUrlWithRetry(`${origin}/sitemap.xml`, 2);
          candidates = parseSitemapXml(sitemapXml, origin);
          if (candidates.length > 0) status = "partial";
        } catch {
          /* abaikan */
        }
      }

      if (
        candidates.length === 0 &&
        feed.news_sources?.base_url &&
        feed.news_sources.base_url !== feed.feed_url
      ) {
        const html = await fetchUrlWithRetry(feed.news_sources.base_url, 2);
        candidates = parseOfficialPortalHtml(html, feed.news_sources.base_url);
        if (candidates.length > 0) status = "partial";
      }
    } catch (err) {
      const fallbackUrl = feed.news_sources?.base_url;
      if (fallbackUrl && fallbackUrl !== feed.feed_url) {
        try {
          const html = await fetchUrlWithRetry(fallbackUrl, 2);
          candidates = parseOfficialPortalHtml(html, fallbackUrl);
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
      last_fetch_status:
        status === "failed" ? `failed: ${errorMessage ?? "error"}` : `${status} (+${inserted})`,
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

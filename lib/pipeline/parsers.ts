import { createHash } from "crypto";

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

export function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

export function stripTags(html: string): string {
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
  const entryMatches =
    itemMatches.length === 0 ? (xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []) : [];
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

/**
 * Adapter khusus portal resmi (DPR.go.id & KPU.go.id) yang mem-parsing struktur
 * artikel/berita HTML, termasuk kartu berita, judul heading, dan tautan `/berita/...`.
 */
export function parseOfficialPortalHtml(html: string, baseUrl: string): FetchedArticleCandidate[] {
  const host = (() => {
    try {
      return new URL(baseUrl).hostname.replace(/^www\./, "").toLowerCase();
    } catch {
      return "";
    }
  })();

  const items: FetchedArticleCandidate[] = [];
  const seen = new Set<string>();

  // 1. Coba parse blok <article> atau kartu berita dengan heading + link
  const articleBlocks = html.match(/<article\b[\s\S]*?<\/article>/gi) ?? [];
  for (const block of articleBlocks) {
    if (items.length >= 15) break;
    const linkMatch = block.match(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>/i);
    if (!linkMatch) continue;
    const heading =
      stripTags(pickTag(block, "h1") || pickTag(block, "h2") || pickTag(block, "h3") || pickTag(block, "h4")) ||
      stripTags(block).slice(0, 160);
    if (heading.length < 20) continue;
    const desc = stripTags(pickTag(block, "p")) || heading;
    const timeMatch = block.match(/<time[^>]*datetime=["']([^"']+)["']/i);
    const publishedAt = timeMatch ? parseIsoOrNull(timeMatch[1]) : null;

    let absUrl: string;
    try {
      const u = new URL(decodeXmlEntities(linkMatch[1]).trim(), baseUrl);
      if (host && !u.hostname.replace(/^www\./, "").toLowerCase().endsWith(host)) continue;
      absUrl = u.toString();
    } catch {
      continue;
    }

    const canonicalUrl = canonicalizeUrl(absUrl);
    if (seen.has(canonicalUrl)) continue;
    seen.add(canonicalUrl);
    items.push({
      title: heading.slice(0, 300),
      url: absUrl,
      canonicalUrl,
      summary: desc.slice(0, 800),
      content: desc.slice(0, 1200),
      author: host.includes("dpr.go.id") ? "Humas DPR RI" : host.includes("kpu.go.id") ? "Humas KPU RI" : null,
      publishedAt,
      contentHash: hashContent(heading, desc),
    });
  }

  if (items.length > 0) return items;

  // 2. Fallback: tautan spesifik berita portal DPR.go.id / KPU.go.id
  const anchorRegex = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html)) !== null && items.length < 15) {
    const href = decodeXmlEntities(match[1]).trim();
    const text = stripTags(match[2]);
    if (!href || text.length < 22 || text.length > 280) continue;

    let u: URL;
    try {
      u = new URL(href, baseUrl);
    } catch {
      continue;
    }
    const uHost = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host && !uHost.endsWith(host)) continue;

    const isDprNews = host.includes("dpr.go.id") && /\/berita\/|\/kegiatan-dpr\//i.test(u.pathname);
    const isKpuNews = host.includes("kpu.go.id") && /\/berita\/|\/baca\/|\/pengumuman\//i.test(u.pathname);
    const isGenericDeepLink =
      !host.includes("dpr.go.id") &&
      !host.includes("kpu.go.id") &&
      u.pathname.split("/").filter(Boolean).length >= 2;

    if (!isDprNews && !isKpuNews && !isGenericDeepLink) continue;
    if (/(^|\/)(login|register|signup|kategori|tag|privacy|tentang|kontak)(\/|$)/i.test(u.pathname)) {
      continue;
    }

    const absUrl = u.toString();
    const canonicalUrl = canonicalizeUrl(absUrl);
    if (seen.has(canonicalUrl)) continue;
    seen.add(canonicalUrl);

    items.push({
      title: text,
      url: absUrl,
      canonicalUrl,
      summary: text,
      content: text,
      author: host.includes("dpr.go.id") ? "Humas DPR RI" : host.includes("kpu.go.id") ? "Humas KPU RI" : null,
      publishedAt: null,
      contentHash: hashContent(text, text),
    });
  }

  return items;
}

/**
 * Evaluasi aturan robots.txt sederhana untuk User-Agent `*` dan `WakilKita-Bot`.
 */
export function parseSitemapXml(xml: string, baseUrl: string): FetchedArticleCandidate[] {
  const items: FetchedArticleCandidate[] = [];
  const seen = new Set<string>();
  const urlBlocks = xml.match(/<url\b[\s\S]*?<\/url>/gi) ?? [];

  for (const block of urlBlocks) {
    if (items.length >= 15) break;
    const loc = stripTags(pickTag(block, "loc"));
    if (!loc || !/\/berita|\/kegiatan/i.test(loc)) continue;
    let absUrl: string;
    try {
      absUrl = new URL(loc, baseUrl).toString();
    } catch {
      continue;
    }
    const canonicalUrl = canonicalizeUrl(absUrl);
    if (seen.has(canonicalUrl)) continue;
    seen.add(canonicalUrl);
    const lastmod = parseIsoOrNull(stripTags(pickTag(block, "lastmod")));
    const slugTitle = decodeURIComponent(absUrl.split("/").filter(Boolean).pop() ?? absUrl)
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim();
    if (slugTitle.length < 12) continue;

    items.push({
      title: slugTitle.slice(0, 300),
      url: absUrl,
      canonicalUrl,
      summary: slugTitle,
      content: slugTitle,
      author: null,
      publishedAt: lastmod,
      contentHash: hashContent(slugTitle, slugTitle),
    });
  }

  return items;
}

export function isAllowedByRobotsTxt(robotsTxt: string, targetPath: string): boolean {
  const lines = robotsTxt.split(/\r?\n/);
  let inApplicableGroup = false;
  const disallows: string[] = [];
  const allows: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.split("#")[0].trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();

    if (key === "user-agent") {
      const ua = val.toLowerCase();
      inApplicableGroup = ua === "*" || ua.includes("wakilkita");
    } else if (inApplicableGroup && key === "disallow" && val) {
      disallows.push(val);
    } else if (inApplicableGroup && key === "allow" && val) {
      allows.push(val);
    }
  }

  // Aturan paling spesifik (terpanjang) yang cocok menang
  const matchedAllow = allows
    .filter((p) => targetPath.startsWith(p))
    .sort((a, b) => b.length - a.length)[0];
  const matchedDisallow = disallows
    .filter((p) => targetPath.startsWith(p))
    .sort((a, b) => b.length - a.length)[0];

  if (!matchedDisallow) return true;
  if (matchedAllow && matchedAllow.length >= matchedDisallow.length) return true;
  return false;
}

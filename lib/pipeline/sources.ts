import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface DefaultSourceFeedSpec {
  name: string;
  publisher: string;
  source_type: "media" | "state_institution";
  base_url: string;
  source_level: number;
  reliability_note: string;
  compliance_note: string;
  feed_url: string;
  feed_type: "rss" | "web" | "official_portal";
  keywords: string[];
  is_active: boolean;
}

// 5 sumber utama sesuai rencana Fase 6 + hasil audit endpoint & robots.txt
export const DEFAULT_NEWS_PIPELINE_SOURCES: DefaultSourceFeedSpec[] = [
  {
    name: "Kompas.com",
    publisher: "Kompas.com",
    source_type: "media",
    base_url: "https://nasional.kompas.com",
    source_level: 4,
    reliability_note: "Media nasional arus utama terverifikasi Dewan Pers.",
    compliance_note:
      "robots.txt Kompas membatasi crawling otomatis untuk non-izin (term-of-use) dan endpoint indeks.kompas.com/rss/nasional saat ini 404; feed dinonaktifkan default agar patuh ToS kecuali ada feed resmi berizin.",
    feed_url: "https://nasional.kompas.com",
    feed_type: "web",
    keywords: ["pemilu", "pilkada", "dpr", "presiden", "gubernur", "bupati", "wali kota", "kpu"],
    is_active: false,
  },
  {
    name: "Tempo.co",
    publisher: "Tempo.co",
    source_type: "media",
    base_url: "https://nasional.tempo.co",
    source_level: 4,
    reliability_note: "Media investigasi & berita nasional terverifikasi Dewan Pers.",
    compliance_note: "RSS publik https://rss.tempo.co/nasional aktif (200 OK); robots.txt mencantumkan Content-Signal.",
    feed_url: "https://rss.tempo.co/nasional",
    feed_type: "rss",
    keywords: ["politik", "pemilu", "kpu", "dpr", "kebijakan", "korupsi", "gubernur"],
    is_active: true,
  },
  {
    name: "CNNIndonesia.com",
    publisher: "CNN Indonesia",
    source_type: "media",
    base_url: "https://www.cnnindonesia.com/nasional/politik",
    source_level: 4,
    reliability_note: "Portal berita nasional jaringan Transmedia.",
    compliance_note: "RSS publik https://www.cnnindonesia.com/nasional/rss aktif (200 OK); robots.txt HTML diproteksi Cloudflare.",
    feed_url: "https://www.cnnindonesia.com/nasional/rss",
    feed_type: "rss",
    keywords: ["politik", "pemilu", "partai", "kandidat", "pilkada", "dpr"],
    is_active: true,
  },
  {
    name: "DPR.go.id",
    publisher: "DPR RI",
    source_type: "state_institution",
    base_url: "https://www.dpr.go.id",
    source_level: 5,
    reliability_note: "Portal resmi Dewan Perwakilan Rakyat Republik Indonesia.",
    compliance_note:
      "robots.txt Allow: / dan /sitemap*; Disallow: /admin/, /api/, /_next/, /private/. Menggunakan adapter official_portal HTML/sitemap.",
    feed_url: "https://www.dpr.go.id/kegiatan-dpr/berita",
    feed_type: "official_portal",
    keywords: ["dpr", "komisi", "ruu", "legislasi", "sidang", "paripurna", "paw"],
    is_active: true,
  },
  {
    name: "KPU.go.id",
    publisher: "KPU RI",
    source_type: "state_institution",
    base_url: "https://www.kpu.go.id",
    source_level: 5,
    reliability_note: "Portal resmi Komisi Pemilihan Umum Republik Indonesia.",
    compliance_note:
      "robots.txt mengizinkan crawl (Disallow kosong); halaman /berita aktif (200 OK) dengan tautan /berita/baca/.",
    feed_url: "https://www.kpu.go.id/berita",
    feed_type: "official_portal",
    keywords: ["kpu", "pemilu", "pilkada", "caleg", "penetapan", "rekapitulasi", "dpt"],
    is_active: true,
  },
];

export async function ensureDefaultPipelineFeeds(admin: SupabaseClient): Promise<{
  sourcesEnsured: number;
  feedsCreated: number;
}> {
  let sourcesEnsured = 0;
  let feedsCreated = 0;

  const { data: existingSources } = await admin
    .from("news_sources")
    .select("id, name, publisher, base_url");
  const { data: existingFeeds } = await admin
    .from("source_feeds")
    .select("id, feed_url, news_source_id");

  const feedByUrl = new Map((existingFeeds ?? []).map((f) => [f.feed_url, f]));

  for (const spec of DEFAULT_NEWS_PIPELINE_SOURCES) {
    const matched = (existingSources ?? []).find(
      (s) =>
        s.name.toLowerCase() === spec.name.toLowerCase() ||
        (s.base_url && spec.base_url.includes(new URL(s.base_url).hostname)) ||
        (s.publisher && s.publisher.toLowerCase() === spec.publisher.toLowerCase()),
    );

    let sourceId = matched?.id;
    if (!sourceId) {
      const { data: inserted, error } = await admin
        .from("news_sources")
        .insert({
          name: spec.name,
          publisher: spec.publisher,
          source_type: spec.source_type,
          base_url: spec.base_url,
          source_level: spec.source_level,
          reliability_note: `${spec.reliability_note} (${spec.compliance_note})`,
          is_active: spec.is_active,
        })
        .select("id")
        .single();
      if (!error && inserted) {
        sourceId = inserted.id;
      }
    }

    if (!sourceId) continue;
    sourcesEnsured += 1;

    if (!feedByUrl.has(spec.feed_url)) {
      const { error: feedErr } = await admin.from("source_feeds").insert({
        news_source_id: sourceId,
        feed_url: spec.feed_url,
        feed_type: spec.feed_type,
        keywords: spec.keywords,
        fetch_interval_minutes: 360,
        is_active: spec.is_active,
      });
      if (!feedErr) feedsCreated += 1;
    }
  }

  return { sourcesEnsured, feedsCreated };
}

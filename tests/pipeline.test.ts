import test from "node:test";
import assert from "node:assert/strict";
import {
  canonicalizeUrl,
  hashContent,
  isAllowedByRobotsTxt,
  parseOfficialPortalHtml,
  parseRssOrAtom,
} from "../lib/pipeline/parsers";
import {
  extractStructuredEntities,
  matchPersonMentions,
} from "../lib/pipeline/matching";

test("canonicalizeUrl menghapus tracking params dan hash untuk dedup", () => {
  const a = canonicalizeUrl("https://nasional.kompas.com/read/123/?utm_source=x&fbclid=abc#top");
  const b = canonicalizeUrl("https://nasional.kompas.com/read/123");
  assert.equal(a, b);
  assert.equal(
    hashContent("Judul   Berita", "Ringkasan  A"),
    hashContent("judul berita", "ringkasan a"),
  );
});

test("parseRssOrAtom mengurai item RSS 2.0 dengan benar", () => {
  const xml = `<?xml version="1.0"?>
    <rss version="2.0"><channel>
      <item>
        <title><![CDATA[DPR Sahkan RUU Pemilu Baru]]></title>
        <link>https://nasional.kompas.com/read/2026/ruu-pemilu?utm_source=rss</link>
        <description>Rapat paripurna DPR RI menyetujui revisi aturan pemilu.</description>
        <pubDate>Thu, 18 Dec 2026 08:00:00 GMT</pubDate>
      </item>
    </channel></rss>`;
  const items = parseRssOrAtom(xml, "https://indeks.kompas.com/rss/nasional");
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "DPR Sahkan RUU Pemilu Baru");
  assert.equal(items[0].canonicalUrl, "https://nasional.kompas.com/read/2026/ruu-pemilu");
});

test("parseOfficialPortalHtml mengurai struktur artikel DPR.go.id dan KPU.go.id", () => {
  const dprHtml = `
    <article>
      <h3><a href="/berita/detail/id/99123">Komisi II DPR RI Bahas Persiapan Tahapan Pemilu Bersama KPU</a></h3>
      <p>Rapat dengar pendapat membahas kesiapan logistik dan pemutakhiran DPT.</p>
      <time datetime="2026-12-18T05:00:00Z">18 Des 2026</time>
    </article>`;
  const dprItems = parseOfficialPortalHtml(dprHtml, "https://www.dpr.go.id/berita");
  assert.equal(dprItems.length, 1);
  assert.equal(dprItems[0].author, "Humas DPR RI");
  assert.ok(dprItems[0].url.startsWith("https://www.dpr.go.id/berita/detail/id/99123"));

  const kpuHtml = `
    <div>
      <a href="/berita/baca/12345/kpu-tetapkan-daftar-pemilih-tetap-nasional">KPU RI Tetapkan Daftar Pemilih Tetap Nasional Secara Terbuka</a>
    </div>`;
  const kpuItems = parseOfficialPortalHtml(kpuHtml, "https://www.kpu.go.id/berita");
  assert.equal(kpuItems.length, 1);
  assert.equal(kpuItems[0].author, "Humas KPU RI");
});

test("isAllowedByRobotsTxt menghormati aturan Allow dan Disallow", () => {
  const robots = `
User-agent: *
Disallow: /admin
Disallow: /private/
Allow: /berita/
`;
  assert.equal(isAllowedByRobotsTxt(robots, "/berita/nasional"), true);
  assert.equal(isAllowedByRobotsTxt(robots, "/admin/settings"), false);
  assert.equal(isAllowedByRobotsTxt(robots, "/private/doc"), false);
});

test("matchPersonMentions mencegah substring palsu dan mendeteksi nama ambigu", () => {
  const persons = [
    { id: "p1", full_name: "Anies Baswedan", slug: "anies-baswedan", aliases: ["Anies"] },
    { id: "p2", full_name: "Ani", slug: "ani", aliases: [] },
    { id: "p3", full_name: "Budi Santoso Putra", slug: "budi-1", aliases: ["Budi Santoso"] },
    { id: "p4", full_name: "Budi Santoso Wijaya", slug: "budi-2", aliases: ["Budi Santoso"] },
  ];

  // "Pertanian" tidak boleh cocok dengan "Ani"
  const falseCheck = matchPersonMentions("Kebijakan pertanian nasional meningkat pesat.", persons);
  assert.equal(falseCheck.length, 0);

  // Nama ambigu "Budi Santoso" terdeteksi sebagai ambiguous
  const ambig = matchPersonMentions("Budi Santoso menghadiri rapat anggaran di Jakarta.", persons);
  assert.equal(ambig.length, 1);
  assert.equal(ambig[0].method, "ambiguous");
  assert.equal(ambig[0].entityId, null);
  assert.equal(ambig[0].ambiguousCandidates?.length, 2);
});

test("extractStructuredEntities mencocokkan partai, jabatan, isu, klaim, dan tokoh unmatched", () => {
  const lookups = {
    persons: [{ id: "p1", full_name: "Prabowo Subianto", slug: "prabowo", aliases: [] }],
    parties: [
      { id: "pt1", name: "Partai Gerakan Indonesia Raya", short_name: "Gerindra", slug: "gerindra" },
    ],
    positions: [
      { id: "pos1", name: "Presiden", slug: "presiden" },
      { id: "pos2", name: "Gubernur", slug: "gubernur" },
    ],
  };

  const text =
    'Presiden Prabowo Subianto bersama kader Gerindra membahas APBN dan RUU Perampasan Aset. ' +
    'Gubernur Rahmat Hidayat menyatakan "Kami siap mengawal transparansi anggaran daerah."';

  const result = extractStructuredEntities(text, lookups);
  assert.equal(result.persons.some((p) => p.entityId === "p1"), true);
  assert.equal(result.parties.some((p) => p.entityId === "pt1"), true);
  assert.equal(result.positions.some((p) => p.entityId === "pos1"), true);
  assert.equal(result.unmatched.some((u) => u.mentionedName === "Rahmat Hidayat"), true);
  assert.equal(result.policyIssues.length >= 2, true);
  assert.equal(result.claims.length, 1);
});

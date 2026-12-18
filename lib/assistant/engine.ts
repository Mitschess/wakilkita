// ============================================================
// WakilKita — Asisten informasi politik berbasis Supabase + Wikipedia.
// Menjawab dari data internal di Supabase (kandidat, pejabat, partai, isu, literasi)
// lalu melengkapinya dengan ringkasan Wikipedia yang diambil secara langsung.
// ============================================================

import {
  fetchActiveNewsSources,
  fetchAllArticles,
  fetchAllCandidatesSummary,
  fetchAllGlossary,
  fetchAllIssues,
  fetchAllParties,
  fetchCandidateBySlug,
  fetchElectionGuides,
} from "@/lib/db/repository";
import type { StrategicIssue } from "@/lib/data/issues";
import type { Party } from "@/lib/data/parties";
import type { GuideItem } from "@/lib/quiz";
import type { Candidate, GlossaryTerm, LiteracyArticle, OfficeKind, PromiseStatus, Source } from "@/lib/types";
import {
  WikiSummary,
  wikiSearch,
  wikiSource,
  wikiSummary,
  wikiTitleFromUrl,
} from "./wikipedia";

export interface AssistantCard {
  kind: "candidate" | "party" | "issue" | "article" | "wiki";
  title: string;
  subtitle?: string;
  href: string;
  imageUrl?: string;
  external?: boolean;
}

export interface AssistantReply {
  content: string;
  sources: Source[];
  cards: AssistantCard[];
  suggestions: string[];
  mode: "local" | "web" | "mixed" | "guard";
}

export interface HistoryItem {
  role: "user" | "assistant";
  content: string;
}

const OFFICE_KIND_LABELS: Record<OfficeKind, string> = {
  presiden: "Presiden",
  wakil_presiden: "Wakil Presiden",
  menteri: "Menteri",
  gubernur: "Gubernur",
  bupati: "Bupati",
  wali_kota: "Wali Kota",
  anggota_dpr: "Anggota DPR RI",
};

const normalize = (text: string) =>
  ` ${text
    .toLowerCase()
    .replace(/walikota/g, "wali kota")
    .replace(/pdi-?p\b|pdip/g, "pdi perjuangan")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;

const hasPhrase = (q: string, phrase: string) => q.includes(` ${phrase} `);
const hasAny = (q: string, phrases: string[]) => phrases.some((p) => hasPhrase(q, p));

const QUESTION_WORDS = new Set(
  "apa siapa itu adalah bagaimana jelaskan tentang yang dan di ke dari berapa kapan mengapa kenapa apakah dong sih saja tolong mohon bisa kah ini tersebut saya aku kamu anda untuk dengan pada para sebagai ada".split(
    " ",
  ),
);

const keywords = (q: string) =>
  q
    .trim()
    .split(" ")
    .filter((w) => w.length >= 3 && !QUESTION_WORDS.has(w));

const ROMAN = ["", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi"];

const PROMISE_LABEL: Record<PromiseStatus, string> = {
  not_started: "belum dimulai",
  in_progress: "sedang berjalan",
  partially_realized: "terealisasi sebagian",
  realized: "terealisasi",
  not_realized: "tidak terealisasi",
  unverifiable: "belum dapat diverifikasi",
};

const PROVINCE_ALIASES: [string, string][] = [
  ["aceh", "Aceh"],
  ["sumatera utara", "Sumatera Utara"], ["sumut", "Sumatera Utara"],
  ["sumatera barat", "Sumatera Barat"], ["sumbar", "Sumatera Barat"],
  ["riau", "Riau"],
  ["jambi", "Jambi"],
  ["sumatera selatan", "Sumatera Selatan"], ["sumsel", "Sumatera Selatan"],
  ["bengkulu", "Bengkulu"],
  ["lampung", "Lampung"],
  ["kepulauan bangka belitung", "Kepulauan Bangka Belitung"],
  ["bangka belitung", "Kepulauan Bangka Belitung"], ["babel", "Kepulauan Bangka Belitung"],
  ["kepulauan riau", "Kepulauan Riau"], ["kepri", "Kepulauan Riau"],
  ["dki jakarta", "DKI Jakarta"], ["jakarta", "DKI Jakarta"], ["dki", "DKI Jakarta"],
  ["jawa barat", "Jawa Barat"], ["jabar", "Jawa Barat"],
  ["jawa tengah", "Jawa Tengah"], ["jateng", "Jawa Tengah"],
  ["daerah istimewa yogyakarta", "Daerah Istimewa Yogyakarta"],
  ["yogyakarta", "Daerah Istimewa Yogyakarta"], ["jogja", "Daerah Istimewa Yogyakarta"],
  ["diy", "Daerah Istimewa Yogyakarta"],
  ["jawa timur", "Jawa Timur"], ["jatim", "Jawa Timur"],
  ["banten", "Banten"],
  ["bali", "Bali"],
  ["nusa tenggara barat", "Nusa Tenggara Barat"], ["ntb", "Nusa Tenggara Barat"],
  ["nusa tenggara timur", "Nusa Tenggara Timur"], ["ntt", "Nusa Tenggara Timur"],
  ["kalimantan barat", "Kalimantan Barat"], ["kalbar", "Kalimantan Barat"],
  ["kalimantan tengah", "Kalimantan Tengah"], ["kalteng", "Kalimantan Tengah"],
  ["kalimantan selatan", "Kalimantan Selatan"], ["kalsel", "Kalimantan Selatan"],
  ["kalimantan timur", "Kalimantan Timur"], ["kaltim", "Kalimantan Timur"],
  ["kalimantan utara", "Kalimantan Utara"], ["kaltara", "Kalimantan Utara"],
  ["sulawesi utara", "Sulawesi Utara"], ["sulut", "Sulawesi Utara"],
  ["sulawesi tengah", "Sulawesi Tengah"], ["sulteng", "Sulawesi Tengah"],
  ["sulawesi selatan", "Sulawesi Selatan"], ["sulsel", "Sulawesi Selatan"],
  ["sulawesi tenggara", "Sulawesi Tenggara"], ["sultra", "Sulawesi Tenggara"],
  ["gorontalo", "Gorontalo"],
  ["sulawesi barat", "Sulawesi Barat"], ["sulbar", "Sulawesi Barat"],
  ["maluku utara", "Maluku Utara"], ["malut", "Maluku Utara"],
  ["maluku", "Maluku"],
  ["papua barat daya", "Papua Barat Daya"],
  ["papua barat", "Papua Barat"],
  ["papua selatan", "Papua Selatan"],
  ["papua tengah", "Papua Tengah"],
  ["papua pegunungan", "Papua Pegunungan"],
  ["papua", "Papua"],
];

const SORTED_PROVINCE_ALIASES = [...PROVINCE_ALIASES].sort((a, b) => b[0].length - a[0].length);

function detectProvince(q: string): { province: string; alias: string } | null {
  for (const [alias, province] of SORTED_PROVINCE_ALIASES) {
    if (hasPhrase(q, alias)) return { province, alias };
  }
  return null;
}

const NAME_STOPWORDS = new Set(
  "muhammad mohammad mohamad moh muh ahmad achmad abdul haji drs dr ir prof andi teuku tengku cut gusti ngurah made nyoman ketut wayan putu kadek komang siti sri nur bin binti dan the".split(
    " ",
  ),
);

const nameTokens = (name: string) =>
  normalize(name)
    .trim()
    .split(" ")
    .filter((t) => t.length >= 3 && !NAME_STOPWORDS.has(t));

const placeName = (c: Candidate) =>
  normalize(c.currentOffice!.region.replace(/^(Kabupaten|Kota|Dapil) /, "")).trim();

function mergeSources(primary: Source[], fallback: Source[], limit = 5): Source[] {
  const seen = new Set<string>();
  const merged: Source[] = [];
  for (const s of [...primary, ...fallback]) {
    const key = s.url || s.id;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(s);
    if (merged.length >= limit) break;
  }
  return merged;
}

interface KnowledgeDoc {
  kind: "issue" | "article" | "glossary" | "guide";
  title: string;
  body: string;
  href: string;
  sources: Source[];
  extra?: string[];
}

interface AssistantIndex {
  loadedAt: number;
  candidates: Candidate[];
  officials: Candidate[];
  parties: Party[];
  partyAliases: [string, string][];
  newsSources: Source[];
  knowledge: KnowledgeDoc[];
  tokenFrequency: Map<string, number>;
  regionWords: Set<string>;
}

const INDEX_TTL_MS = 60_000;
let cachedIndex: AssistantIndex | null = null;

function buildIndex(input: {
  candidates: Candidate[];
  parties: Party[];
  issues: StrategicIssue[];
  articles: LiteracyArticle[];
  glossary: GlossaryTerm[];
  steps: GuideItem[];
  newsSources: Source[];
}): AssistantIndex {
  const officials = input.candidates.filter((c) => c.currentOffice);
  const tokenFrequency = new Map<string, number>();
  for (const c of input.candidates) {
    for (const t of new Set(nameTokens(c.name))) {
      tokenFrequency.set(t, (tokenFrequency.get(t) ?? 0) + 1);
    }
  }
  const regionWords = new Set(
    [...PROVINCE_ALIASES.map(([a]) => a), ...officials.map(placeName)]
      .flatMap((p) => p.split(" "))
      .filter(Boolean),
  );

  const partyAliases: [string, string][] = input.parties.flatMap((p) => [
    [normalize(p.shortName).trim(), p.id],
    [normalize(p.name).trim(), p.id],
  ]);

  const knowledge: KnowledgeDoc[] = [
    ...input.issues.map((i) => ({
      kind: "issue" as const,
      title: i.title,
      body: `${i.summary}. ${i.description} ${i.context}`,
      href: `/isu#${i.slug}`,
      sources: i.sources,
      extra: [
        ...i.subIssues.map((s) => `${s.title}: ${s.description}`),
        ...(i.relatedLaw ? [`Regulasi terkait: ${i.relatedLaw}`] : []),
      ],
    })),
    ...input.glossary.map((g) => ({
      kind: "glossary" as const,
      title: g.term,
      body: g.definition,
      href: "/literasi#glosarium",
      sources: [],
      extra: g.relatedTerms?.length ? [`Istilah terkait: ${g.relatedTerms.join(", ")}`] : [],
    })),
    ...input.articles.map((a) => ({
      kind: "article" as const,
      title: a.title,
      body: `${a.excerpt} ${a.tags.join(" ")}`,
      href: `/literasi/${a.slug}`,
      sources: [],
    })),
    ...input.steps.map((s) => ({
      kind: "guide" as const,
      title: s.title,
      body: s.description,
      href: "/pemilu-101",
      sources: [],
      extra: s.tips,
    })),
  ];

  return {
    loadedAt: Date.now(),
    candidates: input.candidates,
    officials,
    parties: input.parties,
    partyAliases,
    newsSources: input.newsSources,
    knowledge,
    tokenFrequency,
    regionWords,
  };
}

async function getAssistantIndex(): Promise<AssistantIndex> {
  if (cachedIndex && Date.now() - cachedIndex.loadedAt < INDEX_TTL_MS) {
    return cachedIndex;
  }

  const [candRes, partyRes, issueRes, articleRes, glossaryRes, guideRes, newsSources] =
    await Promise.all([
      fetchAllCandidatesSummary(),
      fetchAllParties(false),
      fetchAllIssues(),
      fetchAllArticles(),
      fetchAllGlossary(),
      fetchElectionGuides().catch(() => ({ steps: [] as GuideItem[], antiHoaxTips: [], source: "supabase" as const })),
      fetchActiveNewsSources().catch(() => []),
    ]);

  cachedIndex = buildIndex({
    candidates: candRes.candidates,
    parties: partyRes.parties,
    issues: issueRes.issues,
    articles: articleRes.articles,
    glossary: glossaryRes.glossary,
    steps: guideRes.steps,
    newsSources,
  });
  return cachedIndex;
}

function matchVerifiedNewsSources(idx: AssistantIndex, query: string, limit = 2): Source[] {
  const words = keywords(normalize(query));
  if (idx.newsSources.length === 0) return [];
  const scored = idx.newsSources
    .map((s) => {
      const hay = `${s.name} ${s.publisher ?? ""} ${s.reliabilityNote ?? ""}`.toLowerCase();
      const score = words.reduce((acc, w) => (hay.includes(w) ? acc + 1 : acc), 0);
      return { s, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.s);
}

function matchPeople(idx: AssistantIndex, q: string): Candidate[] {
  const scored: { c: Candidate; score: number }[] = [];
  for (const c of idx.candidates) {
    const full = normalize(c.name).trim();
    if (full.length >= 6 && hasPhrase(q, full)) {
      scored.push({ c, score: 100 });
      continue;
    }
    const tokens = nameTokens(c.name).filter((t) => hasPhrase(q, t));
    if (tokens.length === 0) continue;
    const distinctive = tokens.filter(
      (t) => !idx.regionWords.has(t) && (idx.tokenFrequency.get(t) ?? 0) <= 2 && t.length >= 4,
    );
    const isProfiled = c.profileDepth !== "directory";
    if (tokens.length >= 2 || (distinctive.length === 1 && (isProfiled || distinctive[0].length >= 6))) {
      scored.push({ c, score: tokens.length * 10 + distinctive.length * 5 + (isProfiled ? 8 : 0) });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) return [];
  const best = scored[0].score;
  return scored.filter((s) => s.score >= best - 5).slice(0, 4).map((s) => s.c);
}

function matchParties(idx: AssistantIndex, q: string): Party[] {
  const ids = new Set<string>();
  for (const [alias, id] of idx.partyAliases) {
    if (alias && hasPhrase(q, alias)) ids.add(id);
  }
  return idx.parties.filter((p) => ids.has(p.id));
}

function searchKnowledge(idx: AssistantIndex, q: string): { doc: KnowledgeDoc; score: number }[] {
  const words = keywords(q);
  if (words.length === 0) return [];
  return idx.knowledge
    .map((doc) => {
      const title = normalize(doc.title);
      const body = normalize(doc.body);
      let score = 0;
      if (title.trim().length >= 3 && hasPhrase(q, title.trim())) score += 12;
      for (const w of words) {
        if (title.includes(` ${w} `)) score += doc.kind === "glossary" ? 6 : 4;
        else if (body.includes(` ${w} `)) score += 1;
      }
      return { doc, score };
    })
    .filter((r) => r.score >= 6)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

const candidateCard = (c: Candidate): AssistantCard => ({
  kind: "candidate",
  title: c.name,
  subtitle: `${c.party.shortName} · ${c.currentOffice?.title ?? c.constituency.name}`,
  href: `/kandidat/${c.slug}`,
  imageUrl: c.photoUrl || undefined,
});

const partyCard = (p: Party): AssistantCard => ({
  kind: "party",
  title: p.name,
  subtitle: `${p.dprSeats2024} kursi DPR 2024–2029`,
  href: `/partai/${p.slug}`,
  imageUrl: p.logoUrl || undefined,
});

function candidateSources(c: Candidate): Source[] {
  const all = [
    ...c.claims.flatMap((cl) => cl.sources),
    ...c.timeline.flatMap((t) => t.sources),
    ...c.promises.map((p) => p.source),
  ];
  return mergeSources(all, [], 4);
}

function bioWikiTitle(c: Candidate): string | null {
  const bio = c.claims.flatMap((cl) => cl.sources).find((s) => s.url.includes("wikipedia.org"));
  if (bio) return wikiTitleFromUrl(bio.url);
  return null;
}

type Topic = "program" | "promise" | "track" | "education" | "performance" | "general";

function detectTopic(q: string): Topic {
  if (hasAny(q, ["janji", "realisasi", "terealisasi", "ditepati"])) return "promise";
  if (hasAny(q, ["program", "visi", "misi", "gagasan", "rencana"])) return "program";
  if (hasAny(q, ["pendidikan", "kuliah", "sekolah", "lulusan", "gelar"])) return "education";
  if (hasAny(q, ["kinerja", "capaian", "prestasi", "penghargaan"])) return "performance";
  if (hasAny(q, ["rekam jejak", "riwayat", "karier", "karir", "jabatan", "pernah"])) return "track";
  return "general";
}

function describeOffice(c: Candidate): string {
  const o = c.currentOffice;
  if (!o) return "";
  const where = o.region === o.province ? o.province : `${o.region}, ${o.province}`;
  const parts = [
    o.kind === "anggota_dpr"
      ? `${OFFICE_KIND_LABELS[o.kind]} — ${where}`
      : o.title.toLowerCase().includes(o.province.toLowerCase())
        ? o.title
        : `${o.title}, ${o.province}`,
  ];
  if (o.deputy) parts.push(`wakil: ${o.deputy}`);
  if (o.commission) parts.push(o.commission);
  return parts.join(" · ");
}

function profileAnswer(c: Candidate, topic: Topic): string {
  const lines: string[] = [`**${c.name}** (${c.party.shortName})`];
  if (c.currentOffice) lines.push(`Jabatan saat ini: ${describeOffice(c)}.`);

  if (topic === "program" || (topic === "general" && c.programs.length > 0)) {
    if (c.visionMission) lines.push(`Visi & misi: ${c.visionMission}`);
    if (c.programs.length) lines.push("Program utama:", ...c.programs.slice(0, 5).map((p) => `- ${p}`));
  }
  if (topic === "promise") {
    if (c.promises.length === 0) lines.push("Belum ada janji politik yang tercatat untuk tokoh ini.");
    else
      lines.push(
        "Janji yang dipantau:",
        ...c.promises.map((p) => `- ${p.title} — status: ${PROMISE_LABEL[p.status]} (${p.evidences.length} bukti)`),
      );
  }
  if (topic === "education") {
    lines.push(c.education.length ? "Pendidikan:" : "Data pendidikan belum dihimpun.", ...c.education.map((e) => `- ${e}`));
  }
  if (topic === "performance") {
    if (c.performanceMetrics.length === 0) lines.push("Belum ada indikator kinerja yang tercatat.");
    else lines.push("Indikator kinerja:", ...c.performanceMetrics.map((m) => `- ${m.label}: ${m.value}${m.period ? ` (${m.period})` : ""}`));
  }
  if (topic === "track") {
    const track = c.publicPositions.length ? c.publicPositions : c.occupation;
    lines.push("Rekam jejak jabatan:", ...track.slice(0, 6).map((t) => `- ${t}`));
  }
  if (topic === "general") lines.push(c.biography);
  return lines.join("\n");
}

function partyAnswer(p: Party): string {
  const latest = [...p.electionResults].sort((a, b) => b.year - a.year)[0];
  return [
    `**${p.name} (${p.shortName})**`,
    `Didirikan ${p.founded} · Ketua umum: ${p.chairman} · Spektrum: ${p.spectrum} · Ideologi: ${p.ideology.join(", ")}.`,
    p.description,
    `Kursi DPR 2024–2029: ${p.dprSeats2024}${latest ? ` (perolehan suara ${latest.year}: ${latest.percentage}%)` : ""}.`,
    p.keyPrograms.length ? "Program kunci:" : "",
    ...p.keyPrograms.slice(0, 4).map((k) => `- ${k}`),
  ]
    .filter(Boolean)
    .join("\n");
}

function officeListAnswer(title: string, people: Candidate[], href: string): AssistantReply {
  const shown = people.slice(0, 15);
  const lines = [
    title,
    ...shown.map((c) => `- ${c.name} (${c.party.shortName}) — ${c.currentOffice!.title}${c.currentOffice!.commission ? `, ${c.currentOffice!.commission}` : ""}`),
  ];
  if (people.length > shown.length) {
    lines.push(`…dan ${people.length - shown.length} lainnya. Daftar lengkap ada di halaman direktori.`);
  }
  return {
    content: lines.join("\n"),
    sources: mergeSources(people.flatMap(candidateSources), [], 3),
    cards: [
      ...shown.slice(0, 4).map(candidateCard),
      { kind: "article", title: "Lihat semua di direktori", subtitle: `${people.length} profil`, href },
    ],
    suggestions: [],
    mode: "local",
  };
}

const RECOMMENDATION = [
  "terbaik", "harus saya pilih", "sebaiknya saya pilih", "rekomendasi", "rekomendasikan",
  "siapa yang bagus", "lebih bagus", "lebih baik mana", "pilih siapa", "layak dipilih",
];

const POLITICAL_HINTS = [
  "pemilu", "pilkada", "pilpres", "pileg", "partai", "dpr", "dpd", "mpr", "dprd", "kpu", "bawaslu",
  "presiden", "wakil presiden", "menteri", "gubernur", "bupati", "wali kota", "kepala daerah",
  "undang undang", "uu", "ruu", "perppu", "konstitusi", "demokrasi", "politik", "kebijakan",
  "pemerintah", "negara", "mahkamah", "mk", "kpk", "korupsi", "apbn", "apbd", "anggaran", "pajak",
  "kabinet", "legislatif", "eksekutif", "yudikatif", "koalisi", "oposisi", "kampanye", "caleg",
  "dapil", "tps", "dpt", "golput", "otonomi", "pancasila", "ideologi", "hukum", "pemilih",
  "kandidat", "calon", "suara", "parlemen", "fraksi", "komisi",
];

function guardReply(): AssistantReply {
  return {
    content:
      "WakilKita tidak memberikan rekomendasi atau menilai kandidat mana yang terbaik.\n\nSesuai prinsip netralitas, kami menyajikan rekam jejak, janji, dan sumber yang bisa diperiksa sendiri. Gunakan fitur Bandingkan untuk melihat beberapa kandidat berdampingan, lalu putuskan berdasarkan nilai dan kebutuhanmu.",
    sources: [],
    cards: [{ kind: "article", title: "Bandingkan kandidat", subtitle: "Lihat profil berdampingan", href: "/bandingkan" }],
    suggestions: ["Apa program unggulan Anies Baswedan?", "Apa janji politik Prabowo Subianto?"],
    mode: "guard",
  };
}

function smalltalk(q: string): AssistantReply | null {
  const greet = ["halo", "hai", "hello", "hi", "hey", "pagi", "siang", "sore", "malam", "assalamualaikum"];
  const thanks = ["terima kasih", "makasih", "thanks", "thank you", "oke", "ok", "sip", "siap"];
  const who = ["siapa kamu", "kamu siapa", "siapa anda", "anda siapa", "kamu bisa apa", "bisa apa"];
  const trimmed = q.trim();
  if (who.some((w) => trimmed.includes(w))) {
    return {
      content:
        "Saya asisten informasi WakilKita. Saya menjawab dari basis data Supabase internal — 1.100+ profil gubernur, bupati, wali kota, anggota DPR RI, dan kandidat, plus data partai, isu strategis, dan glosarium pemilu — lalu melengkapinya dengan ringkasan Wikipedia yang diambil langsung.\n\nSaya tidak memakai model AI berbayar dan tidak memberi rekomendasi pilihan politik.",
      sources: [],
      cards: [],
      suggestions: STARTER_SUGGESTIONS,
      mode: "local",
    };
  }
  if (greet.some((g) => trimmed === g || trimmed.startsWith(`${g} `)) && trimmed.split(" ").length <= 3) {
    return {
      content: "Halo! Tanyakan apa saja tentang pejabat, kandidat, partai, atau istilah pemilu. Contohnya: siapa bupati di daerahmu, atau siapa saja anggota DPR dari dapilmu.",
      sources: [],
      cards: [],
      suggestions: STARTER_SUGGESTIONS,
      mode: "local",
    };
  }
  if (thanks.some((t) => trimmed === t || trimmed.startsWith(`${t} `)) && trimmed.split(" ").length <= 4) {
    return { content: "Sama-sama. Silakan tanya lagi kapan saja.", sources: [], cards: [], suggestions: [], mode: "local" };
  }
  return null;
}

export const STARTER_SUGGESTIONS = [
  "Siapa gubernur Jawa Timur?",
  "Siapa anggota DPR dari dapil Jawa Timur IV?",
  "Apa janji politik Prabowo Subianto?",
  "Apa itu ambang batas parlemen?",
];

function officeLookup(idx: AssistantIndex, q: string): AssistantReply | null {
  const prov = detectProvince(q);
  const asksGovernor = hasAny(q, ["gubernur"]);
  const asksRegent = hasAny(q, ["bupati", "kabupaten"]);
  const asksMayor = hasAny(q, ["wali kota", "walkot"]);
  const asksDpr = hasAny(q, ["dpr", "dpr ri", "anggota dewan", "legislator", "dapil", "wakil rakyat"]);

  const regional = idx.officials.filter((c) => c.currentOffice!.kind === "bupati" || c.currentOffice!.kind === "wali_kota");
  const placeHits = regional
    .filter((c) => hasPhrase(q, placeName(c)))
    .sort((a, b) => placeName(b).length - placeName(a).length);
  if (placeHits.length && !asksDpr && !asksGovernor) {
    const longest = placeName(placeHits[0]).length;
    const sameName = placeHits.filter((c) => placeName(c).length === longest);
    const wanted = asksRegent ? "bupati" : asksMayor || hasPhrase(q, "kota") ? "wali_kota" : null;
    const narrowed = wanted ? sameName.filter((c) => c.currentOffice!.kind === wanted) : [];
    const hits = narrowed.length ? narrowed : sameName;
    return {
      content: hits.map((c) => profileAnswer(c, "general")).join("\n\n"),
      sources: mergeSources(hits.flatMap(candidateSources), [], 4),
      cards: hits.map(candidateCard),
      suggestions: [`Siapa gubernur ${hits[0].currentOffice!.province}?`, `Siapa anggota DPR dari ${hits[0].currentOffice!.province}?`],
      mode: "local",
    };
  }

  if (!prov) return null;

  if (asksDpr) {
    const numberMatch = q.slice(q.indexOf(` ${prov.alias} `) + prov.alias.length + 2).match(/^(?:dapil )?([ivx]+|\d{1,2})\b/);
    let dapil: string | null = null;
    if (numberMatch) {
      const n = /^\d+$/.test(numberMatch[1]) ? ROMAN[Number(numberMatch[1])] : numberMatch[1];
      if (n) dapil = `${prov.province} ${n.toUpperCase()}`;
    }
    const members = idx.officials.filter(
      (c) =>
        c.currentOffice!.kind === "anggota_dpr" &&
        c.currentOffice!.province === prov.province &&
        (!dapil || c.currentOffice!.region === `Dapil ${dapil}`),
    );
    if (members.length === 0) return null;
    return officeListAnswer(
      `Anggota DPR RI 2024–2029 dari ${dapil ? `dapil ${dapil}` : prov.province} (${members.length} orang):`,
      members,
      `/kandidat?provinsi=${encodeURIComponent(prov.province)}&jabatan=anggota_dpr`,
    );
  }

  if (asksGovernor || (!asksRegent && !asksMayor && hasAny(q, ["pemimpin", "kepala daerah", "pemerintah"]))) {
    const gov = idx.officials.find((c) => c.currentOffice!.kind === "gubernur" && c.currentOffice!.province === prov.province);
    if (!gov) return null;
    return {
      content: profileAnswer(gov, "general"),
      sources: candidateSources(gov),
      cards: [candidateCard(gov)],
      suggestions: [`Siapa saja bupati di ${prov.province}?`, `Siapa anggota DPR dari ${prov.province}?`],
      mode: "local",
    };
  }

  if (asksRegent || asksMayor) {
    const kinds = asksRegent && asksMayor ? ["bupati", "wali_kota"] : asksRegent ? ["bupati"] : ["wali_kota"];
    const heads = idx.officials.filter((c) => kinds.includes(c.currentOffice!.kind) && c.currentOffice!.province === prov.province);
    if (heads.length === 0) return null;
    const label = kinds.length === 2 ? "Bupati dan wali kota" : kinds[0] === "bupati" ? "Bupati" : "Wali kota";
    const kindParam = kinds.length === 2 ? "" : `&jabatan=${kinds[0]}`;
    return officeListAnswer(
      `${label} di ${prov.province} (${heads.length} orang):`,
      heads,
      `/kandidat?provinsi=${encodeURIComponent(prov.province)}${kindParam}`,
    );
  }
  return null;
}

async function enrichWithWikipedia(title: string | null): Promise<WikiSummary | null> {
  if (!title) return null;
  return wikiSummary(title);
}

export async function answer(message: string, history: HistoryItem[] = []): Promise<AssistantReply> {
  const q = normalize(message);

  if (RECOMMENDATION.some((r) => q.includes(` ${r}`))) return guardReply();

  const chat = smalltalk(q);
  if (chat) return chat;

  const idx = await getAssistantIndex();

  const office = officeLookup(idx, q);
  if (office) return office;

  const topic = detectTopic(q);
  let people = matchPeople(idx, q);
  const parties = hasPhrase(q, "partai") || people.length === 0 ? matchParties(idx, q) : [];

  if (people.length === 0 && parties.length === 0 && topic !== "general") {
    const lastUser = [...history].reverse().find((h) => h.role === "user");
    if (lastUser) people = matchPeople(idx, normalize(lastUser.content)).slice(0, 1);
  }

  if (people.length > 0) {
    const main = people.filter((p) => p.profileDepth !== "directory");
    const focusSummary = (main.length ? main : people).slice(0, 2);
    const focus = await Promise.all(
      focusSummary.map(async (c) => (await fetchCandidateBySlug(c.slug)) ?? c),
    );
    const sections = focus.map((c) => profileAnswer(c, topic));
    const sources = focus.flatMap(candidateSources);

    let mode: AssistantReply["mode"] = "local";
    if (focus.length === 1) {
      const wiki = await enrichWithWikipedia(bioWikiTitle(focus[0]) ?? focus[0].name);
      if (wiki && normalize(wiki.title).includes(normalize(focus[0].name).trim().split(" ")[0])) {
        sections.push(`Ringkasan Wikipedia:\n${wiki.extract}`);
        sources.unshift(wikiSource(wiki));
        mode = "mixed";
      }
    }

    const others = people.filter((p) => !focusSummary.includes(p));
    if (others.length) sections.push(`Nama lain yang mirip: ${others.map((o) => o.name).join(", ")}.`);

    const first = focus[0];
    return {
      content: sections.join("\n\n"),
      sources: mergeSources(sources, matchVerifiedNewsSources(idx, message, 1), 5),
      cards: focus.map(candidateCard),
      suggestions:
        first.profileDepth === "directory"
          ? [`Siapa anggota DPR dari ${first.currentOffice?.province ?? first.constituency.province}?`]
          : [`Apa janji politik ${first.name}?`, `Bagaimana rekam jejak ${first.name}?`, `Apa program ${first.name}?`].filter(
              (s) => normalize(s) !== q,
            ),
      mode,
    };
  }

  if (parties.length > 0) {
    return {
      content: parties.slice(0, 2).map(partyAnswer).join("\n\n"),
      sources: mergeSources(
        parties.flatMap((p) =>
          p.website
            ? [{ id: `party-${p.id}`, name: `Situs resmi ${p.shortName}`, url: p.website, sourceType: "other" as const, publisher: p.name, accessedAt: new Date().toISOString().slice(0, 10) }]
            : [],
        ),
        matchVerifiedNewsSources(idx, "partai pemilu kpu", 2),
        4,
      ),
      cards: parties.map(partyCard),
      suggestions: parties.length === 1 ? [`Berapa kursi DPR ${parties[0].shortName}?`, "Bandingkan partai-partai di DPR"] : [],
      mode: "local",
    };
  }

  const docs = searchKnowledge(idx, q);
  if (docs.length > 0) {
    const top = docs[0].doc;
    const lines = [`**${top.title}**`, top.body, ...(top.extra ?? []).slice(0, 5).map((e) => `- ${e}`)];
    const related = docs.slice(1).map((d) => d.doc);
    return {
      content: lines.join("\n"),
      sources: mergeSources(top.sources, matchVerifiedNewsSources(idx, message, 2), 4),
      cards: [top, ...related].map((d) => ({
        kind: d.kind === "issue" ? ("issue" as const) : ("article" as const),
        title: d.title,
        subtitle: { issue: "Isu strategis", article: "Artikel literasi", glossary: "Glosarium", guide: "Panduan pemilu" }[d.kind],
        href: d.href,
      })),
      suggestions: [],
      mode: "local",
    };
  }

  const political = POLITICAL_HINTS.some((h) => hasPhrase(q, h)) || hasPhrase(q, "siapa");
  if (political) {
    const query = keywords(q).join(" ") || message;
    const titles = await wikiSearch(query, 3);
    const summary = titles.length ? await wikiSummary(titles[0]) : null;
    if (summary) {
      return {
        content: `Data internal WakilKita belum memuat topik ini, jadi berikut ringkasan dari Wikipedia:\n\n**${summary.title}**${summary.description ? ` — ${summary.description}` : ""}\n${summary.extract}`,
        sources: mergeSources([wikiSource(summary)], matchVerifiedNewsSources(idx, message, 2), 3),
        cards: titles.slice(1).map((t) => ({
          kind: "wiki" as const,
          title: t,
          subtitle: "Wikipedia",
          href: `https://id.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, "_"))}`,
          external: true,
        })),
        suggestions: [],
        mode: "web",
      };
    }
  }

  return {
    content:
      "Maaf, saya belum menemukan jawabannya di data WakilKita maupun Wikipedia. Coba sebut nama tokoh, partai, provinsi, kabupaten/kota, dapil, atau istilah pemilu secara lebih spesifik.",
    sources: [],
    cards: [],
    suggestions: STARTER_SUGGESTIONS,
    mode: "local",
  };
}

// ============================================================
// POLITRACK — Pembuat data seed
//
// Fungsi murni: mengubah data statis di lib/data/* menjadi baris-baris tabel
// Supabase. Tidak menyentuh database, jadi bisa diuji tanpa koneksi.
// Penulisan ke database ada di run.ts.
// ============================================================

import { mockCandidates, profiledCandidates } from "@/lib/data/candidates";
import { mockParties } from "@/lib/data/parties";
import { antiHoaxTips, pemilu101Steps, strategicIssues } from "@/lib/data/issues";
import { mockArticles, mockGlossary } from "@/lib/data/articles";
import { quizCategories, quizQuestions } from "@/lib/data/quiz";
import type { Candidate, CurrentOffice, OfficeKind, Source, VerificationStatus } from "@/lib/types";
import { slugify, uuid } from "./uuid";

export type Row = Record<string, unknown>;

/** Urutan tabel = urutan insert yang aman terhadap foreign key. */
export const SEED_ORDER = [
  "regions",
  "organizations",
  "positions",
  "news_sources",
  "parties",
  "party_track_records",
  "party_election_results",
  "elections",
  "constituencies",
  "persons",
  "candidacies",
  "appointments",
  "track_records",
  "track_record_sources",
  "promises",
  "promise_sources",
  "promise_evidences",
  "promise_evidence_sources",
  "performance_metrics",
  "performance_metric_sources",
  "issues",
  "issue_sources",
  "issue_stances",
  "issue_stance_sources",
  "literacy_articles",
  "glossary_terms",
  "election_guides",
  "quiz_questions",
] as const;

export type SeedTable = (typeof SEED_ORDER)[number];
export type SeedData = Record<SeedTable, Row[]>;

export interface SeedOptions {
  /**
   * Terbitkan rekam jejak, janji, metrik, dan sikap isu dari 11 profil contoh.
   * Default false: sumbernya masih placeholder (example.com / beranda situs),
   * jadi sebaiknya lolos verifikasi nyata dulu sebelum tampil publik.
   */
  publishDemo: boolean;
}

// ---------- helper ----------

const isoDate = (s?: string | null): string | null => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);
const nz = <T>(v: T | undefined | null): T | null => (v === undefined || v === null || v === "" ? null : v);

const PARTY_ALIAS: Record<string, string> = { "p-indep": "p-independen" };
const partyKey = (id: string) => PARTY_ALIAS[id] ?? id;

const ELECTION_KEY = (e: { name: string; year: number }) => `${e.name}|${e.year}`;

const CATEGORY_MAP: Record<string, string> = {
  jabatan: "career",
  kebijakan: "policy",
  program: "policy",
  pendidikan: "education",
  organisasi: "organizational",
};

const OFFICE: Record<OfficeKind, { name: string; level: string; slug: string; role: string }> = {
  presiden: { name: "Presiden", level: "national", slug: "presiden", role: "calon_presiden_wapres" },
  wakil_presiden: { name: "Wakil Presiden", level: "national", slug: "wakil-presiden", role: "calon_presiden_wapres" },
  menteri: { name: "Menteri", level: "national", slug: "menteri", role: "calon" },
  gubernur: { name: "Gubernur", level: "provincial", slug: "gubernur", role: "calon_gubernur" },
  bupati: { name: "Bupati", level: "regency", slug: "bupati", role: "calon_bupati" },
  wali_kota: { name: "Wali Kota", level: "city", slug: "wali-kota", role: "calon_wali_kota" },
  anggota_dpr: { name: "Anggota DPR RI", level: "national", slug: "anggota-dpr-ri", role: "calon_legislatif" },
};

function roleFor(c: Candidate): string {
  const n = c.election.name;
  if (/Presiden/i.test(n)) return "calon_presiden_wapres";
  if (/Gubernur/i.test(n)) return "calon_gubernur";
  if (/Bupati/i.test(n)) return "calon_bupati";
  if (/Wali Kota/i.test(n)) return "calon_wali_kota";
  if (/Legislatif/i.test(n)) return "calon_legislatif";
  return c.currentOffice ? OFFICE[c.currentOffice.kind].role : "calon";
}

function worstStatus(list: VerificationStatus[]): VerificationStatus {
  if (list.length === 0) return "unverified";
  if (list.every((s) => s === "verified")) return "verified";
  if (list.some((s) => s === "rejected")) return "rejected";
  if (list.some((s) => s === "verified" || s === "partially_verified")) return "partially_verified";
  return list.includes("needs_review") ? "needs_review" : "unverified";
}

// ---------- builder ----------

export function buildSeed(opts: SeedOptions): SeedData {
  const out = Object.fromEntries(SEED_ORDER.map((t) => [t, [] as Row[]])) as SeedData;
  const publishDemo = opts.publishDemo;

  // Tabel dengan kunci alami: kumpulkan di Map supaya otomatis tanpa duplikat.
  const regions = new Map<string, Row>();
  const orgs = new Map<string, Row>();
  const positions = new Map<string, Row>();
  const newsSources = new Map<string, Row>();
  const parties = new Map<string, Row>();
  const elections = new Map<string, Row>();
  const constituencies = new Map<string, Row>();
  const candidacies = new Map<string, Row>();
  const sourceRows: Record<string, Map<string, Row>> = {
    track_record_sources: new Map(),
    promise_sources: new Map(),
    promise_evidence_sources: new Map(),
    performance_metric_sources: new Map(),
    issue_sources: new Map(),
    issue_stance_sources: new Map(),
  };

  // ----- regions -----
  const countryId = uuid("region:country:indonesia");
  regions.set(countryId, { id: countryId, parent_id: null, official_code: null, name: "Indonesia", region_type: "country" });

  const provinceId = (province: string) => {
    const id = uuid(`region:province:${province}`);
    if (!regions.has(id)) {
      regions.set(id, { id, parent_id: countryId, official_code: null, name: province, region_type: "province" });
    }
    return id;
  };
  const localRegionId = (province: string, name: string, type: "regency" | "city") => {
    const id = uuid(`region:${type}:${province}|${name}`);
    if (!regions.has(id)) {
      regions.set(id, { id, parent_id: provinceId(province), official_code: null, name, region_type: type });
    }
    return id;
  };

  // ----- organizations & positions -----
  const orgOf = (kind: OfficeKind, province: string, region: string): { orgId: string; regionId: string } => {
    if (kind === "anggota_dpr") {
      const id = uuid("org:dpr-ri");
      if (!orgs.has(id)) {
        orgs.set(id, {
          id, parent_id: null, region_id: countryId,
          name: "Dewan Perwakilan Rakyat Republik Indonesia", slug: "dpr-ri",
          organization_type: "legislative", description: null, website_url: "https://www.dpr.go.id", is_active: true,
        });
      }
      return { orgId: id, regionId: provinceId(province) };
    }
    if (kind === "presiden" || kind === "wakil_presiden" || kind === "menteri") {
      const id = uuid("org:pemerintah-ri");
      if (!orgs.has(id)) {
        orgs.set(id, {
          id, parent_id: null, region_id: countryId,
          name: "Pemerintah Republik Indonesia", slug: "pemerintah-ri",
          organization_type: "national_government", description: null, website_url: "https://www.indonesia.go.id",
          is_active: true,
        });
      }
      return { orgId: id, regionId: countryId };
    }
    if (kind === "gubernur") {
      const id = uuid(`org:provinsi:${province}`);
      const regionId = provinceId(province);
      if (!orgs.has(id)) {
        orgs.set(id, {
          id, parent_id: null, region_id: regionId, name: `Pemerintah Provinsi ${province}`,
          slug: slugify(`pemerintah-provinsi-${province}`), organization_type: "provincial_government",
          description: null, website_url: null, is_active: true,
        });
      }
      return { orgId: id, regionId };
    }
    const type = kind === "bupati" ? "regency" : "city";
    const regionId = localRegionId(province, region, type);
    const id = uuid(`org:${type}:${province}|${region}`);
    if (!orgs.has(id)) {
      orgs.set(id, {
        id, parent_id: null, region_id: regionId, name: `Pemerintah ${region}`,
        slug: slugify(`pemerintah-${region}`), organization_type: `${type}_government`,
        description: null, website_url: null, is_active: true,
      });
    }
    return { orgId: id, regionId };
  };
  const positionId = (kind: OfficeKind) => {
    const o = OFFICE[kind];
    const id = uuid(`position:${o.slug}`);
    if (!positions.has(id)) {
      positions.set(id, {
        id, name: o.name, slug: o.slug, position_level: o.level,
        position_type: kind === "anggota_dpr" ? "legislative" : "executive", description: null,
        is_elected: kind !== "menteri",
      });
    }
    return id;
  };

  // ----- news_sources (penerbit) & baris sumber -----
  const newsSourceId = (s: Pick<Source, "name" | "publisher" | "sourceType" | "url" | "reliabilityNote">) => {
    const key = s.publisher || s.name;
    const id = uuid(`news_source:${key}`);
    if (!newsSources.has(id)) {
      let base: string | null = null;
      try { base = new URL(s.url).origin; } catch { /* url tidak valid */ }
      newsSources.set(id, {
        id, name: key, source_type: s.sourceType, publisher: key, base_url: base,
        source_level: null, reliability_note: nz(s.reliabilityNote), is_active: true,
      });
    }
    return id;
  };

  const addSource = (
    table: keyof typeof sourceRows,
    parentCol: string,
    parentId: string,
    s: Source,
    extra: Row = {},
  ) => {
    const id = uuid(`${table}:${parentId}:${s.url}`);
    sourceRows[table].set(id, {
      id,
      [parentCol]: parentId,
      news_article_id: null,
      news_source_id: newsSourceId(s),
      source_url: s.url,
      source_title: s.name,
      evidence_excerpt: null,
      published_at: isoDate(s.publishedAt),
      accessed_at: isoDate(s.accessedAt),
      ...extra,
    });
  };

  // ----- parties -----
  for (const p of mockParties) {
    const id = uuid(`party:${partyKey(p.id)}`);
    parties.set(id, {
      id, name: p.name, short_name: p.shortName, slug: p.slug, color: p.color, logo_url: nz(p.logoUrl),
      website_url: nz(p.website), secondary_color: nz(p.secondaryColor), founded_year: p.founded,
      chairman: nz(p.chairman), ideology: p.ideology, spectrum: p.spectrum, description: nz(p.description),
      vision: nz(p.vision), mission: p.mission, key_programs: p.keyPrograms, focus_areas: p.focusAreas,
      head_office: nz(p.headOffice), dpr_seats_2024: p.dprSeats2024, member_count: nz(p.memberCount),
    });
    p.trackRecords.forEach((t) =>
      out.party_track_records.push({
        id: uuid(`party_track_record:${p.id}:${t.id}`), party_id: id, year: t.year, title: t.title,
        description: t.description, category: t.category, sentiment: t.sentiment,
      }),
    );
    p.electionResults.forEach((r) =>
      out.party_election_results.push({
        id: uuid(`party_election_result:${p.id}:${r.year}:${r.electionType}`), party_id: id, year: r.year,
        election_type: r.electionType, votes: r.votes, percentage: r.percentage, seats: r.seats,
        total_seats: r.totalSeats, rank: r.rank,
      }),
    );
  }
  const partyIdFor = (c: Candidate): string => {
    const key = partyKey(c.party.id);
    const id = uuid(`party:${key}`);
    if (!parties.has(id)) {
      parties.set(id, {
        id, name: c.party.name, short_name: c.party.shortName, slug: slugify(c.party.shortName),
        color: nz(c.party.color), logo_url: nz(c.party.logoUrl), website_url: null, secondary_color: null,
        founded_year: null, chairman: null, ideology: [], spectrum: null, description: null, vision: null,
        mission: [], key_programs: [], focus_areas: [], head_office: null, dpr_seats_2024: null, member_count: null,
      });
    }
    return id;
  };

  // ----- issues (sebelum sikap isu) -----
  const issueSlugById = new Map(strategicIssues.map((i) => [i.id, i.slug]));
  const issueCategory = new Map<string, string>();
  for (const c of profiledCandidates) for (const s of c.issueStances ?? []) issueCategory.set(s.issueId, s.category);

  for (const i of strategicIssues) {
    const id = uuid(`issue:${i.slug}`);
    out.issues.push({
      id, title: i.title, slug: i.slug, category: nz(issueCategory.get(i.id)), description: nz(i.description),
      is_published: true, summary: nz(i.summary), context: nz(i.context), related_law: nz(i.relatedLaw),
      sub_issues: i.subIssues,
    });
    i.sources.forEach((s) => addSource("issue_sources", "issue_id", id, s));
  }

  // ----- persons, candidacies, appointments, dan data profil lengkap -----
  for (const c of mockCandidates) {
    const personId = uuid(`person:${c.slug}`);
    const isDirectory = c.profileDepth === "directory";
    const refSources = (c.claims[0]?.sources ?? c.timeline[0]?.sources ?? []) as Source[];

    out.persons.push({
      id: personId, full_name: c.name, slug: c.slug, photo_url: nz(c.photoUrl), biography: nz(c.biography),
      birth_date: null, birth_place: null, aliases: [], public_profile_url: isDirectory ? nz(refSources[1]?.url) : null,
      profile_depth: isDirectory ? "directory" : "full", is_published: true,
      education: c.education, occupation: c.occupation, organizations: c.organizations,
      public_positions: c.publicPositions,
    });

    // election
    const eKey = ELECTION_KEY(c.election);
    const electionId = uuid(`election:${eKey}`);
    const office: CurrentOffice | undefined = c.currentOffice;
    let officeRef: { orgId: string; regionId: string } | undefined;
    if (office) officeRef = orgOf(office.kind, office.province, office.region);

    if (!elections.has(electionId)) {
      const regional = office && office.kind !== "anggota_dpr" && /Pilkada|Penetapan/.test(c.election.name);
      elections.set(electionId, {
        id: electionId, name: c.election.name, election_type: c.election.type, year: c.election.year,
        region_id: regional ? officeRef!.regionId : null, start_date: null, end_date: null, description: null,
      });
    }

    // constituency
    const constituencyId = uuid(`constituency:${eKey}|${c.constituency.name}`);
    if (!constituencies.has(constituencyId)) {
      constituencies.set(constituencyId, {
        id: constituencyId, election_id: electionId, region_id: null, name: c.constituency.name,
        province_name: nz(c.constituency.province), city_name: nz(c.constituency.city), constituency_code: null,
      });
    }

    // candidacy
    const role = roleFor(c);
    const candidacyId = uuid(`candidacy:${c.slug}|${eKey}|${role}`);
    const isPaw = Boolean(office?.replacing?.length);
    candidacies.set(candidacyId, {
      id: candidacyId, person_id: personId, election_id: electionId, party_id: partyIdFor(c),
      constituency_id: constituencyId, candidate_number: null, candidacy_role: role,
      result_status: c.electionResult ?? (office ? (isPaw ? "pengganti_antar_waktu" : "terpilih") : null),
      vote_count: nz(office?.votes), vision_mission: nz(c.visionMission), programs: c.programs, is_published: true,
    });

    // appointment (jabatan saat ini)
    if (office && officeRef) {
      const apptId = uuid(`appointment:${c.slug}|current`);
      out.appointments.push({
        id: apptId, person_id: personId, position_id: positionId(office.kind), organization_id: officeRef.orgId,
        region_id: officeRef.regionId, start_date: isoDate(office.startDate), end_date: isoDate(office.endDate),
        is_acting: Boolean(office.acting), appointment_status: "active",
        appointment_reference: isDirectory ? nz(refSources[0]?.url) : null,
        notes: isPaw ? "Pergantian antar waktu; tanggal pelantikan belum tercatat." : null, is_published: true,
        details: {
          title: office.title, kind: office.kind, region: office.region, province: office.province,
          deputy: office.deputy ?? null, commission: office.commission ?? null, votes: office.votes ?? null,
          replacing: office.replacing ?? [],
        },
      });
    }

    // Profil direktori: klaim/linimasa hanya turunan dari jabatan → tidak di-seed ulang.
    if (isDirectory) continue;

    // ----- 11 profil lengkap -----
    const visible = publishDemo;

    const pushTrack = (kind: "claim" | "timeline", t: {
      id: string; title: string; description: string; category: string; periodStart?: string; periodEnd?: string;
      verificationStatus: VerificationStatus; verificationNote?: string; verifiedAt?: string; sources: Source[];
    }) => {
      const id = uuid(`track_record:${c.slug}:${kind}:${t.id}`);
      const start = isoDate(t.periodStart);
      const end = isoDate(t.periodEnd);
      out.track_records.push({
        id, person_id: personId, appointment_id: null, title: t.title, description: t.description,
        category: CATEGORY_MAP[t.category] ?? "other", factual_status: "confirmed",
        verification_status: t.verificationStatus, occurrence_date: kind === "timeline" ? start : null,
        period_start: start, period_end: start && end && end < start ? null : end,
        verification_note: nz(t.verificationNote), verified_at: isoDate(t.verifiedAt),
        is_published: visible, entry_kind: kind,
      });
      t.sources.forEach((s) => addSource("track_record_sources", "track_record_id", id, s));
    };
    c.claims.forEach((x) => pushTrack("claim", x));
    c.timeline.forEach((x) => pushTrack("timeline", x));

    for (const p of c.promises) {
      const pid = uuid(`promise:${c.slug}:${p.id}`);
      out.promises.push({
        id: pid, person_id: personId, candidacy_id: candidacyId, title: p.title, description: p.description,
        sector: nz(p.sector), target: nz(p.target), status: p.status, target_date: null, is_published: visible,
      });
      addSource("promise_sources", "promise_id", pid, p.source);
      for (const ev of p.evidences) {
        const eid = uuid(`promise_evidence:${c.slug}:${ev.id}`);
        out.promise_evidences.push({
          id: eid, promise_id: pid, title: ev.title, description: nz(ev.description),
          evidence_date: isoDate(ev.evidenceDate), verification_status: ev.verificationStatus,
        });
        addSource("promise_evidence_sources", "promise_evidence_id", eid, ev.source);
      }
    }

    for (const m of c.performanceMetrics) {
      const mid = uuid(`performance_metric:${c.slug}:${m.id}`);
      out.performance_metrics.push({
        id: mid, person_id: personId, appointment_id: null, label: m.label, value: m.value, unit: null,
        description: nz(m.description), period_start: null, period_end: null, period_label: nz(m.period),
        verification_status: m.verificationStatus, is_published: visible,
      });
      addSource("performance_metric_sources", "performance_metric_id", mid, m.source);
    }

    for (const s of c.issueStances ?? []) {
      const slug = issueSlugById.get(s.issueId);
      if (!slug) continue;
      const sid = uuid(`issue_stance:${c.slug}:${s.id}`);
      out.issue_stances.push({
        id: sid, person_id: personId, issue_id: uuid(`issue:${slug}`), stance: s.stance, description: nz(s.description),
        statement_date: null, verification_status: worstStatus(s.verifiedNews.map((n) => n.verificationStatus)),
        is_published: visible,
      });
      for (const n of s.verifiedNews) {
        addSource(
          "issue_stance_sources", "issue_stance_id", sid,
          { id: n.id, name: n.title, url: n.url, sourceType: "media", publisher: n.media, publishedAt: n.publishedAt, accessedAt: "" },
          { evidence_excerpt: nz(n.snippet), verification_status: n.verificationStatus },
        );
      }
    }
  }

  // ----- literasi -----
  for (const a of mockArticles) {
    out.literacy_articles.push({
      id: uuid(`literacy_article:${a.slug}`), slug: a.slug, title: a.title, excerpt: nz(a.excerpt), content: a.content,
      category: nz(a.category), author_id: null, author_name: nz(a.author),
      read_time_minutes: a.readTime > 0 ? a.readTime : null, tags: a.tags, is_published: true,
      published_at: isoDate(a.publishedAt),
    });
  }
  for (const g of mockGlossary) {
    out.glossary_terms.push({
      id: uuid(`glossary:${g.term}`), term: g.term, slug: slugify(g.term), definition: g.definition,
      related_terms: g.relatedTerms ?? [], is_published: true,
    });
  }

  // ----- panduan pemilu 101 & kuis -----
  for (const s of pemilu101Steps) {
    out.election_guides.push({
      id: uuid(`guide:step:${s.id}`),
      guide_type: "pemilu101_step",
      sort_order: s.step,
      slug: `step-${s.id}`,
      title: s.title,
      description: s.description,
      icon: nz(s.icon),
      tips: s.tips,
      metadata: {},
      is_published: true,
    });
  }
  antiHoaxTips.forEach((tip, i) => {
    out.election_guides.push({
      id: uuid(`guide:hoax:${tip.id}`),
      guide_type: "anti_hoax_tip",
      sort_order: i + 1,
      slug: `hoax-${tip.id}`,
      title: tip.title,
      description: tip.description,
      icon: nz(tip.icon),
      tips: [],
      metadata: {},
      is_published: true,
    });
  });
  const catLabel = new Map(quizCategories.map((c) => [c.id, c.label]));
  quizQuestions.forEach((q, idx) => {
    out.quiz_questions.push({
      id: uuid(`quiz:${q.id}`),
      slug: q.id,
      category: q.category,
      category_label: catLabel.get(q.category) ?? q.category,
      category_icon: nz(q.categoryIcon),
      question: q.question,
      options: q.options,
      sort_order: idx + 1,
      is_published: true,
    });
  });

  // ----- keluarkan Map ke array -----
  out.regions = [...regions.values()];
  out.organizations = [...orgs.values()];
  out.positions = [...positions.values()];
  out.news_sources = [...newsSources.values()];
  out.parties = [...parties.values()];
  out.elections = [...elections.values()];
  out.constituencies = [...constituencies.values()];
  out.candidacies = [...candidacies.values()];
  for (const [t, m] of Object.entries(sourceRows)) out[t as SeedTable] = [...m.values()];

  return out;
}

export function summarize(seed: SeedData): Record<string, number> {
  return Object.fromEntries(SEED_ORDER.map((t) => [t, seed[t].length]));
}

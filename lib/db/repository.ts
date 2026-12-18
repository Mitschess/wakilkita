import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isMockFallbackAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { mockCandidates, getCandidateBySlug as getStaticCandidateBySlug } from "@/lib/data/candidates";
import { mockParties, getPartyBySlug as getStaticPartyBySlug, type Party as DetailedParty } from "@/lib/data/parties";
import { strategicIssues, type StrategicIssue } from "@/lib/data/issues";
import {
  mockArticles,
  mockGlossary,
  getArticleBySlug as getStaticArticleBySlug,
} from "@/lib/data/articles";
import { antiHoaxTips, pemilu101Steps } from "@/lib/data/issues";
import { quizCategories, quizQuestions } from "@/lib/data/quiz";
import type { GuideItem, QuizOption, QuizQuestionItem } from "@/lib/quiz";
import type {
  Candidate,
  Claim,
  CurrentOffice,
  Evidence,
  GlossaryTerm,
  IssueStance,
  LiteracyArticle,
  OfficeKind,
  PerformanceMetric,
  Promise as CandidatePromise,
  PromiseStatus,
  Source,
  SourceType,
  TimelineEvent,
  VerificationStatus,
} from "@/lib/types";

// ============================================================
// WakilKita — Unified Server Data Repository
// Membaca langsung dari Supabase. Fallback ke data statis (lib/data/*)
// HANYA aktif jika WAKILKITA_ALLOW_MOCK_FALLBACK=true diset eksplisit.
// ============================================================

function assertMockAllowed(context: string, cause?: unknown): void {
  if (!isMockFallbackAllowed()) {
    const detail = cause instanceof Error ? cause.message : cause ? String(cause) : "";
    throw new Error(
      `Gagal memuat ${context} dari Supabase${detail ? `: ${detail}` : ""}. Fallback mock dinonaktifkan.`,
    );
  }
}

type AnyRow = Record<string, unknown>;

const REVERSE_CATEGORY: Record<string, TimelineEvent["category"]> = {
  career: "jabatan",
  policy: "kebijakan",
  education: "pendidikan",
  organizational: "organisasi",
};

function toSource(row: AnyRow, fallbackId: string): Source {
  const ns = (row.news_sources as AnyRow | null) ?? null;
  return {
    id: String(row.id ?? fallbackId),
    name: String(row.source_title ?? ns?.name ?? "Sumber publik"),
    url: String(row.source_url ?? ns?.base_url ?? "#"),
    sourceType: (ns?.source_type as SourceType) ?? "public_document",
    publisher: ns?.publisher ? String(ns.publisher) : undefined,
    publishedAt: row.published_at ? String(row.published_at).slice(0, 10) : undefined,
    accessedAt: row.accessed_at ? String(row.accessed_at).slice(0, 10) : "",
    reliabilityNote: ns?.reliability_note ? String(ns.reliability_note) : undefined,
  };
}

function buildDirectorySynthesis(
  personId: string,
  person: AnyRow,
  office: CurrentOffice,
  appt: AnyRow,
): { claims: Claim[]; timeline: TimelineEvent[] } {
  const sources: Source[] = [];
  if (appt.appointment_reference) {
    sources.push({
      id: `src-ref-${personId}`,
      name: "Referensi penetapan jabatan",
      url: String(appt.appointment_reference),
      sourceType: "public_document",
      accessedAt: "",
    });
  }
  if (person.public_profile_url) {
    sources.push({
      id: `src-wiki-${personId}`,
      name: `Wikipedia — ${String(person.full_name)}`,
      url: String(person.public_profile_url),
      sourceType: "other",
      publisher: "Wikipedia Bahasa Indonesia",
      accessedAt: "",
    });
  }

  const startDate = office.startDate ?? "2024-10-01";
  const year = Number(startDate.slice(0, 4)) || 2024;
  const claim: Claim = {
    id: `cl-dir-${personId}`,
    candidateId: personId,
    title: `Menjabat sebagai ${office.title}`,
    description: `${String(person.full_name)} tercatat menjabat sebagai ${office.title} (${office.region}, ${office.province}).`,
    category: "jabatan",
    periodStart: office.startDate,
    periodEnd: office.endDate,
    verificationStatus: "verified",
    sources,
  };

  const timeline: TimelineEvent = {
    id: `tl-dir-${personId}`,
    candidateId: personId,
    year,
    title: office.title,
    description: `Masa jabatan di ${office.region}, ${office.province}.`,
    category: "jabatan",
    periodStart: startDate,
    periodEnd: office.endDate,
    sources,
    verificationStatus: "verified",
  };

  return { claims: [claim], timeline: [timeline] };
}

function mapCurrentOffice(appt: AnyRow | undefined): CurrentOffice | undefined {
  if (!appt) return undefined;
  const details = (appt.details as AnyRow | null) ?? {};
  const kind = (details.kind as OfficeKind | undefined) ?? undefined;
  if (!kind) return undefined;
  return {
    kind,
    title: String(details.title ?? ""),
    region: String(details.region ?? ""),
    province: String(details.province ?? ""),
    startDate: appt.start_date ? String(appt.start_date) : undefined,
    endDate: appt.end_date ? String(appt.end_date) : undefined,
    acting: Boolean(appt.is_acting),
    deputy: details.deputy ? String(details.deputy) : undefined,
    commission: details.commission ? String(details.commission) : undefined,
    votes: typeof details.votes === "number" ? details.votes : undefined,
    replacing:
      Array.isArray(details.replacing) && details.replacing.length > 0
        ? (details.replacing as string[])
        : undefined,
  };
}

function mapPersonSummaryToCandidate(row: AnyRow): Candidate {
  const candidacies = Array.isArray(row.candidacies) ? (row.candidacies as AnyRow[]) : [];
  const primaryCand = candidacies[0];
  const partyRow = (primaryCand?.parties as AnyRow | null) ?? null;
  const electionRow = (primaryCand?.elections as AnyRow | null) ?? null;
  const constituencyRow = (primaryCand?.constituencies as AnyRow | null) ?? null;
  const appointments = Array.isArray(row.appointments) ? (row.appointments as AnyRow[]) : [];
  const activeAppt = appointments.find((a) => a.appointment_status === "active") ?? appointments[0];
  const currentOffice = mapCurrentOffice(activeAppt);

  return {
    id: String(row.id),
    name: String(row.full_name),
    slug: String(row.slug),
    photoUrl: String(row.photo_url ?? ""),
    party: {
      id: String(partyRow?.id ?? "p-independen"),
      name: String(partyRow?.name ?? "Independen"),
      shortName: String(partyRow?.short_name ?? "Independen"),
      color: String(partyRow?.color ?? "#5F5D57"),
      logoUrl: partyRow?.logo_url ? String(partyRow.logo_url) : undefined,
    },
    election: {
      id: String(electionRow?.id ?? "e-2024"),
      name: String(electionRow?.name ?? "Pemilu 2024"),
      type: String(electionRow?.election_type ?? "Eksekutif"),
      year: Number(electionRow?.year ?? 2024),
      region: constituencyRow?.province_name ? String(constituencyRow.province_name) : undefined,
    },
    constituency: {
      id: String(constituencyRow?.id ?? "d-default"),
      name: String(constituencyRow?.name ?? currentOffice?.region ?? "Indonesia"),
      province: String(constituencyRow?.province_name ?? currentOffice?.province ?? "Nasional"),
      city: constituencyRow?.city_name ? String(constituencyRow.city_name) : undefined,
      electionId: String(electionRow?.id ?? "e-2024"),
    },
    biography: String(row.biography ?? ""),
    education: Array.isArray(row.education) ? (row.education as string[]) : [],
    occupation: Array.isArray(row.occupation) ? (row.occupation as string[]) : [],
    publicPositions: Array.isArray(row.public_positions) ? (row.public_positions as string[]) : [],
    organizations: Array.isArray(row.organizations) ? (row.organizations as string[]) : [],
    visionMission: String(primaryCand?.vision_mission ?? ""),
    programs: Array.isArray(primaryCand?.programs) ? (primaryCand.programs as string[]) : [],
    claims: [],
    promises: [],
    timeline: [],
    performanceMetrics: [],
    issueStances: [],
    currentOffice,
    profileDepth: row.profile_depth === "full" ? "full" : "directory",
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export async function fetchAllCandidatesSummary(): Promise<{
  candidates: Candidate[];
  source: "supabase" | "static";
}> {
  if (!isSupabaseConfigured()) {
    assertMockAllowed("daftar kandidat (Supabase belum dikonfigurasi)");
    return { candidates: mockCandidates, source: "static" };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("persons")
      .select(
        `
        id, full_name, slug, photo_url, biography, profile_depth, updated_at,
        education, occupation, organizations, public_positions, public_profile_url,
        candidacies (
          id, vision_mission, programs,
          parties (id, name, short_name, slug, color, logo_url),
          elections (id, name, election_type, year),
          constituencies (id, name, province_name, city_name)
        ),
        appointments (
          id, start_date, end_date, is_acting, appointment_status, appointment_reference, details
        )
      `,
      )
      .order("full_name", { ascending: true })
      .limit(2000);

    if (error) {
      assertMockAllowed("daftar kandidat", error.message);
      return { candidates: mockCandidates, source: "static" };
    }

    return {
      candidates: (data ?? []).map((row) => mapPersonSummaryToCandidate(row as unknown as AnyRow)),
      source: "supabase",
    };
  } catch (err) {
    assertMockAllowed("daftar kandidat", err);
    return { candidates: mockCandidates, source: "static" };
  }
}

export async function fetchCandidateBySlug(slug: string): Promise<Candidate | undefined> {
  if (!isSupabaseConfigured()) {
    assertMockAllowed(`profil kandidat ${slug}`);
    return getStaticCandidateBySlug(slug);
  }

  try {
    const supabase = await createClient();
    const { data: person, error } = await supabase
      .from("persons")
      .select(
        `
        id, full_name, slug, photo_url, biography, profile_depth, updated_at,
        education, occupation, organizations, public_positions, public_profile_url,
        candidacies (
          id, vision_mission, programs,
          parties (id, name, short_name, slug, color, logo_url),
          elections (id, name, election_type, year),
          constituencies (id, name, province_name, city_name)
        ),
        appointments (
          id, start_date, end_date, is_acting, appointment_status, appointment_reference, details
        )
      `,
      )
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      assertMockAllowed(`profil kandidat ${slug}`, error.message);
      return getStaticCandidateBySlug(slug);
    }
    if (!person) return undefined;

    const base = mapPersonSummaryToCandidate(person as unknown as AnyRow);

    if (base.profileDepth === "directory" && base.currentOffice) {
      const appointments = Array.isArray(person.appointments) ? (person.appointments as AnyRow[]) : [];
      const activeAppt = appointments.find((a) => a.appointment_status === "active") ?? appointments[0] ?? {};
      const synth = buildDirectorySynthesis(base.id, person as unknown as AnyRow, base.currentOffice, activeAppt);
      base.claims = synth.claims;
      base.timeline = synth.timeline;
      return base;
    }

    return hydrateFullCandidate(supabase, base);
  } catch (err) {
    assertMockAllowed(`profil kandidat ${slug}`, err);
    return getStaticCandidateBySlug(slug);
  }
}

async function hydrateFullCandidate(
  supabase: Awaited<ReturnType<typeof createClient>>,
  base: Candidate,
): Promise<Candidate> {

    // Hydrate full profile details in parallel
    const [trRes, prRes, pmRes, isRes] = await Promise.all([
      supabase
        .from("track_records")
        .select(
          `id, title, description, category, verification_status, occurrence_date, period_start, period_end,
           verification_note, verified_at, entry_kind,
           track_record_sources (id, source_url, source_title, published_at, accessed_at, news_sources (name, publisher, source_type, base_url, reliability_note))`,
        )
        .eq("person_id", base.id)
        .order("period_start", { ascending: false }),
      supabase
        .from("promises")
        .select(
          `id, title, description, sector, target, status, created_at, updated_at,
           promise_sources (id, source_url, source_title, published_at, accessed_at, news_sources (name, publisher, source_type, base_url, reliability_note)),
           promise_evidences (
             id, title, description, evidence_date, verification_status,
             promise_evidence_sources (id, source_url, source_title, published_at, accessed_at, news_sources (name, publisher, source_type, base_url, reliability_note))
           )`,
        )
        .eq("person_id", base.id),
      supabase
        .from("performance_metrics")
        .select(
          `id, label, value, description, period_label, verification_status,
           performance_metric_sources (id, source_url, source_title, published_at, accessed_at, news_sources (name, publisher, source_type, base_url, reliability_note))`,
        )
        .eq("person_id", base.id),
      supabase
        .from("issue_stances")
        .select(
          `id, stance, description, verification_status,
           issues (id, slug, title, category),
           issue_stance_sources (id, source_url, source_title, evidence_excerpt, published_at, verification_status, news_sources (name, publisher))`,
        )
        .eq("person_id", base.id),
    ]);

    const claims: Claim[] = [];
    const timeline: TimelineEvent[] = [];
    for (const row of (trRes.data ?? []) as unknown as AnyRow[]) {
      const srcs = Array.isArray(row.track_record_sources)
        ? (row.track_record_sources as AnyRow[]).map((s, idx) => toSource(s, `trs-${idx}`))
        : [];
      if (row.entry_kind === "timeline") {
        const start = String(row.period_start ?? row.occurrence_date ?? "2024-01-01");
        timeline.push({
          id: String(row.id),
          candidateId: base.id,
          year: Number(start.slice(0, 4)) || 2024,
          title: String(row.title),
          description: String(row.description),
          category: REVERSE_CATEGORY[String(row.category)] ?? "jabatan",
          periodStart: start,
          periodEnd: row.period_end ? String(row.period_end) : undefined,
          sources: srcs,
          verificationStatus: row.verification_status as VerificationStatus,
        });
      } else {
        claims.push({
          id: String(row.id),
          candidateId: base.id,
          title: String(row.title),
          description: String(row.description),
          category: String(row.category),
          periodStart: row.period_start ? String(row.period_start) : undefined,
          periodEnd: row.period_end ? String(row.period_end) : undefined,
          verificationStatus: row.verification_status as VerificationStatus,
          verificationNote: row.verification_note ? String(row.verification_note) : undefined,
          sources: srcs,
          verifiedAt: row.verified_at ? String(row.verified_at).slice(0, 10) : undefined,
        });
      }
    }

    const promises: CandidatePromise[] = ((prRes.data ?? []) as unknown as AnyRow[]).map((row) => {
      const pSources = Array.isArray(row.promise_sources) ? (row.promise_sources as AnyRow[]) : [];
      const evidences: Evidence[] = (
        Array.isArray(row.promise_evidences) ? (row.promise_evidences as AnyRow[]) : []
      ).map((ev) => {
        const evSrcs = Array.isArray(ev.promise_evidence_sources)
          ? (ev.promise_evidence_sources as AnyRow[])
          : [];
        return {
          id: String(ev.id),
          promiseId: String(row.id),
          title: String(ev.title),
          description: String(ev.description ?? ""),
          source: toSource(evSrcs[0] ?? {}, `pes-${ev.id}`),
          evidenceDate: String(ev.evidence_date ?? ""),
          verificationStatus: ev.verification_status as VerificationStatus,
        };
      });

      return {
        id: String(row.id),
        candidateId: base.id,
        title: String(row.title),
        description: String(row.description),
        sector: String(row.sector ?? "Umum"),
        target: row.target ? String(row.target) : undefined,
        status: row.status as PromiseStatus,
        source: toSource(pSources[0] ?? {}, `ps-${row.id}`),
        evidences,
        createdAt: String(row.created_at ?? ""),
        updatedAt: String(row.updated_at ?? ""),
      };
    });

    const performanceMetrics: PerformanceMetric[] = ((pmRes.data ?? []) as unknown as AnyRow[]).map((row) => {
      const mSources = Array.isArray(row.performance_metric_sources)
        ? (row.performance_metric_sources as AnyRow[])
        : [];
      return {
        id: String(row.id),
        candidateId: base.id,
        label: String(row.label),
        value: String(row.value),
        description: row.description ? String(row.description) : undefined,
        period: row.period_label ? String(row.period_label) : undefined,
        source: toSource(mSources[0] ?? {}, `pms-${row.id}`),
        verificationStatus: row.verification_status as VerificationStatus,
      };
    });

    const issueStances: IssueStance[] = ((isRes.data ?? []) as unknown as AnyRow[]).map((row) => {
      const issue = (row.issues as AnyRow | null) ?? {};
      const srcs = Array.isArray(row.issue_stance_sources) ? (row.issue_stance_sources as AnyRow[]) : [];
      return {
        id: String(row.id),
        issueId: String(issue.slug ?? issue.id ?? ""),
        issueTitle: String(issue.title ?? ""),
        category: String(issue.category ?? ""),
        stance: String(row.stance),
        description: String(row.description ?? ""),
        verifiedNews: srcs.map((s) => {
          const ns = (s.news_sources as AnyRow | null) ?? {};
          return {
            id: String(s.id),
            title: String(s.source_title ?? ""),
            media: String(ns.publisher ?? ns.name ?? "Media"),
            url: String(s.source_url ?? "#"),
            publishedAt: s.published_at ? String(s.published_at).slice(0, 10) : "",
            snippet: String(s.evidence_excerpt ?? ""),
            verificationStatus: (s.verification_status as VerificationStatus) ?? "unverified",
          };
        }),
      };
    });

    base.claims = claims;
    base.timeline = timeline;
    base.promises = promises;
    base.performanceMetrics = performanceMetrics;
    base.issueStances = issueStances;

    return base;
}

export async function fetchCandidatesByIdsOrSlugs(ids: string[]): Promise<Candidate[]> {
  if (ids.length === 0) return [];
  if (!isSupabaseConfigured()) {
    assertMockAllowed("perbandingan kandidat");
    return ids
      .map((id) => mockCandidates.find((c) => c.id === id || c.slug === id))
      .filter((c): c is Candidate => Boolean(c));
  }

  try {
    const supabase = await createClient();
    const results = await Promise.all(
      ids.map(async (idOrSlug) => {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
        const col = isUuid ? "id" : "slug";
        const { data, error } = await supabase
          .from("persons")
          .select(
            `
            id, full_name, slug, photo_url, biography, profile_depth, updated_at,
            education, occupation, organizations, public_positions, public_profile_url,
            candidacies (
              id, vision_mission, programs,
              parties (id, name, short_name, slug, color, logo_url),
              elections (id, name, election_type, year),
              constituencies (id, name, province_name, city_name)
            ),
            appointments (
              id, start_date, end_date, is_acting, appointment_status, appointment_reference, details
            )
          `,
          )
          .eq(col, idOrSlug)
          .maybeSingle();

        if (error) {
          assertMockAllowed(`kandidat ${idOrSlug}`, error.message);
          return mockCandidates.find((c) => c.id === idOrSlug || c.slug === idOrSlug);
        }
        if (!data) return undefined;

        const base = mapPersonSummaryToCandidate(data as unknown as AnyRow);
        if (base.profileDepth === "directory" && base.currentOffice) {
          const appointments = Array.isArray(data.appointments) ? (data.appointments as AnyRow[]) : [];
          const activeAppt = appointments.find((a) => a.appointment_status === "active") ?? appointments[0] ?? {};
          const synth = buildDirectorySynthesis(base.id, data as unknown as AnyRow, base.currentOffice, activeAppt);
          base.claims = synth.claims;
          base.timeline = synth.timeline;
          return base;
        }
        return hydrateFullCandidate(supabase, base);
      }),
    );

    return results.filter((c): c is Candidate => Boolean(c));
  } catch (err) {
    assertMockAllowed("perbandingan kandidat", err);
    return ids
      .map((id) => mockCandidates.find((c) => c.id === id || c.slug === id))
      .filter((c): c is Candidate => Boolean(c));
  }
}

export async function fetchAllIssueStancesWithCandidates(): Promise<
  { issueId: string; candidate: Candidate; stance: IssueStance }[]
> {
  if (!isSupabaseConfigured()) {
    assertMockAllowed("posisi isu kandidat");
    return mockCandidates.flatMap((c) =>
      (c.issueStances ?? []).map((st) => ({ issueId: st.issueId, candidate: c, stance: st })),
    );
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("issue_stances")
      .select(
        `id, stance, description, verification_status,
         issues (id, slug, title, category),
         persons (id, full_name, slug, photo_url, biography, profile_depth, updated_at)`,
      )
      .eq("is_published", true);

    if (error) {
      assertMockAllowed("posisi isu kandidat", error.message);
      return mockCandidates.flatMap((c) =>
        (c.issueStances ?? []).map((st) => ({ issueId: st.issueId, candidate: c, stance: st })),
      );
    }

    return ((data ?? []) as unknown as AnyRow[])
      .filter((row) => row.persons && row.issues)
      .map((row) => {
        const p = row.persons as AnyRow;
        const iss = row.issues as AnyRow;
        const candidate: Candidate = {
          id: String(p.id),
          name: String(p.full_name),
          slug: String(p.slug),
          photoUrl: String(p.photo_url ?? ""),
          party: { id: "p", name: "Partai", shortName: "-", color: "#5F5D57" },
          election: { id: "e", name: "Pemilu", type: "Eksekutif", year: 2024 },
          constituency: { id: "d", name: "Indonesia", province: "Nasional", electionId: "e" },
          biography: String(p.biography ?? ""),
          education: [],
          occupation: [],
          publicPositions: [],
          organizations: [],
          visionMission: "",
          programs: [],
          claims: [],
          promises: [],
          timeline: [],
          performanceMetrics: [],
          profileDepth: p.profile_depth === "full" ? "full" : "directory",
          updatedAt: String(p.updated_at ?? ""),
        };
        const stance: IssueStance = {
          id: String(row.id),
          issueId: String(iss.slug ?? iss.id ?? ""),
          issueTitle: String(iss.title ?? ""),
          category: String(iss.category ?? ""),
          stance: String(row.stance),
          description: String(row.description ?? ""),
          verifiedNews: [],
        };
        return { issueId: stance.issueId, candidate, stance };
      });
  } catch (err) {
    assertMockAllowed("posisi isu kandidat", err);
    return mockCandidates.flatMap((c) =>
      (c.issueStances ?? []).map((st) => ({ issueId: st.issueId, candidate: c, stance: st })),
    );
  }
}

function mapPartyRow(row: AnyRow): DetailedParty {
  const trackRecords = Array.isArray(row.party_track_records)
    ? (row.party_track_records as AnyRow[]).map((t) => ({
        id: String(t.id),
        year: Number(t.year),
        title: String(t.title),
        description: String(t.description),
        category: t.category as "prestasi" | "kontroversi" | "kebijakan" | "pemilu",
        sentiment: t.sentiment as "positive" | "negative" | "neutral",
      }))
    : [];

  const electionResults = Array.isArray(row.party_election_results)
    ? (row.party_election_results as AnyRow[])
        .map((r) => ({
          year: Number(r.year),
          electionType: String(r.election_type),
          votes: Number(r.votes ?? 0),
          percentage: Number(r.percentage ?? 0),
          seats: Number(r.seats ?? 0),
          totalSeats: Number(r.total_seats ?? 0),
          rank: Number(r.rank ?? 0),
        }))
        .sort((a, b) => a.year - b.year)
    : [];

  return {
    id: String(row.id),
    slug: String(row.slug ?? ""),
    name: String(row.name),
    shortName: String(row.short_name ?? row.name),
    color: String(row.color ?? "#5F5D57"),
    secondaryColor: String(row.secondary_color ?? "#F6F5F0"),
    logoUrl: String(row.logo_url ?? ""),
    founded: Number(row.founded_year ?? 0),
    chairman: String(row.chairman ?? "-"),
    ideology: Array.isArray(row.ideology) ? (row.ideology as string[]) : [],
    spectrum: (row.spectrum as DetailedParty["spectrum"]) ?? "tengah",
    description: String(row.description ?? ""),
    vision: String(row.vision ?? ""),
    mission: Array.isArray(row.mission) ? (row.mission as string[]) : [],
    keyPrograms: Array.isArray(row.key_programs) ? (row.key_programs as string[]) : [],
    focusAreas: Array.isArray(row.focus_areas) ? (row.focus_areas as string[]) : [],
    website: String(row.website_url ?? ""),
    headOffice: String(row.head_office ?? ""),
    dprSeats2024: Number(row.dpr_seats_2024 ?? 0),
    memberCount: String(row.member_count ?? "-"),
    electionResults,
    trackRecords,
  };
}

export async function fetchAllParties(parliamentOnly = true): Promise<{
  parties: DetailedParty[];
  source: "supabase" | "static";
}> {
  if (!isSupabaseConfigured()) {
    assertMockAllowed("daftar partai");
    return { parties: mockParties, source: "static" };
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("parties")
      .select("*, party_track_records(*), party_election_results(*)")
      .order("dpr_seats_2024", { ascending: false, nullsFirst: false });

    if (parliamentOnly) {
      query = query.gt("dpr_seats_2024", 0);
    }

    const { data, error } = await query;
    if (error) {
      assertMockAllowed("daftar partai", error.message);
      return { parties: mockParties, source: "static" };
    }

    return {
      parties: (data ?? []).map((r) => mapPartyRow(r as unknown as AnyRow)),
      source: "supabase",
    };
  } catch (err) {
    assertMockAllowed("daftar partai", err);
    return { parties: mockParties, source: "static" };
  }
}

export async function fetchPartyBySlug(slug: string): Promise<DetailedParty | undefined> {
  if (!isSupabaseConfigured()) {
    assertMockAllowed(`detail partai ${slug}`);
    return getStaticPartyBySlug(slug);
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("parties")
      .select("*, party_track_records(*), party_election_results(*)")
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      assertMockAllowed(`detail partai ${slug}`, error.message);
      return getStaticPartyBySlug(slug);
    }
    if (!data) return undefined;

    return mapPartyRow(data as unknown as AnyRow);
  } catch (err) {
    assertMockAllowed(`detail partai ${slug}`, err);
    return getStaticPartyBySlug(slug);
  }
}

export async function fetchAllIssues(): Promise<{
  issues: StrategicIssue[];
  source: "supabase" | "static";
}> {
  if (!isSupabaseConfigured()) {
    assertMockAllowed("isu strategis");
    return { issues: strategicIssues, source: "static" };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("issues")
      .select(
        `id, title, slug, category, description, summary, context, related_law, sub_issues,
         issue_sources (id, source_url, source_title, published_at, accessed_at, news_sources (name, publisher, source_type, base_url, reliability_note))`,
      )
      .eq("is_published", true)
      .order("title", { ascending: true });

    if (error) {
      assertMockAllowed("isu strategis", error.message);
      return { issues: strategicIssues, source: "static" };
    }

    const issues: StrategicIssue[] = ((data ?? []) as unknown as AnyRow[]).map((row) => ({
      id: String(row.id),
      slug: String(row.slug),
      title: String(row.title),
      summary: String(row.summary ?? ""),
      description: String(row.description ?? ""),
      context: String(row.context ?? ""),
      relatedLaw: row.related_law ? String(row.related_law) : undefined,
      subIssues: Array.isArray(row.sub_issues) ? (row.sub_issues as StrategicIssue["subIssues"]) : [],
      sources: Array.isArray(row.issue_sources)
        ? (row.issue_sources as AnyRow[]).map((s, idx) => toSource(s, `isrc-${idx}`))
        : [],
    }));

    return { issues, source: "supabase" };
  } catch (err) {
    assertMockAllowed("isu strategis", err);
    return { issues: strategicIssues, source: "static" };
  }
}

export async function fetchAllArticles(): Promise<{
  articles: LiteracyArticle[];
  source: "supabase" | "static";
}> {
  if (!isSupabaseConfigured()) {
    assertMockAllowed("artikel literasi");
    return { articles: mockArticles, source: "static" };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("literacy_articles")
      .select("id, slug, title, excerpt, content, category, author_name, read_time_minutes, tags, published_at")
      .eq("is_published", true)
      .order("published_at", { ascending: false });

    if (error) {
      assertMockAllowed("artikel literasi", error.message);
      return { articles: mockArticles, source: "static" };
    }

    const articles: LiteracyArticle[] = ((data ?? []) as unknown as AnyRow[]).map((row) => ({
      id: String(row.id),
      slug: String(row.slug),
      title: String(row.title),
      excerpt: String(row.excerpt ?? ""),
      content: String(row.content),
      category: String(row.category ?? "Umum"),
      author: String(row.author_name ?? "Tim Redaksi WakilKita"),
      publishedAt: row.published_at ? String(row.published_at).slice(0, 10) : "",
      readTime: Number(row.read_time_minutes ?? 5),
      tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    }));

    return { articles, source: "supabase" };
  } catch (err) {
    assertMockAllowed("artikel literasi", err);
    return { articles: mockArticles, source: "static" };
  }
}

export async function fetchArticleBySlug(slug: string): Promise<LiteracyArticle | undefined> {
  if (!isSupabaseConfigured()) {
    assertMockAllowed(`artikel ${slug}`);
    return getStaticArticleBySlug(slug);
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("literacy_articles")
      .select("id, slug, title, excerpt, content, category, author_name, read_time_minutes, tags, published_at")
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();

    if (error) {
      assertMockAllowed(`artikel ${slug}`, error.message);
      return getStaticArticleBySlug(slug);
    }
    if (!data) return undefined;

    const row = data as unknown as AnyRow;
    return {
      id: String(row.id),
      slug: String(row.slug),
      title: String(row.title),
      excerpt: String(row.excerpt ?? ""),
      content: String(row.content),
      category: String(row.category ?? "Umum"),
      author: String(row.author_name ?? "Tim Redaksi WakilKita"),
      publishedAt: row.published_at ? String(row.published_at).slice(0, 10) : "",
      readTime: Number(row.read_time_minutes ?? 5),
      tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    };
  } catch (err) {
    assertMockAllowed(`artikel ${slug}`, err);
    return getStaticArticleBySlug(slug);
  }
}

export async function fetchAllGlossary(): Promise<{
  glossary: GlossaryTerm[];
  source: "supabase" | "static";
}> {
  if (!isSupabaseConfigured()) {
    assertMockAllowed("glosarium");
    return { glossary: mockGlossary, source: "static" };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("glossary_terms")
      .select("id, term, definition, related_terms")
      .eq("is_published", true)
      .order("term", { ascending: true });

    if (error) {
      assertMockAllowed("glosarium", error.message);
      return { glossary: mockGlossary, source: "static" };
    }

    const glossary: GlossaryTerm[] = ((data ?? []) as unknown as AnyRow[]).map((row) => ({
      id: String(row.id),
      term: String(row.term),
      definition: String(row.definition),
      relatedTerms: Array.isArray(row.related_terms) ? (row.related_terms as string[]) : [],
    }));

    return { glossary, source: "supabase" };
  } catch (err) {
    assertMockAllowed("glosarium", err);
    return { glossary: mockGlossary, source: "static" };
  }
}

export async function fetchElectionGuides(): Promise<{
  steps: GuideItem[];
  antiHoaxTips: GuideItem[];
  source: "supabase" | "static";
}> {
  const staticResult = () => ({
    steps: pemilu101Steps.map((s) => ({
      id: s.id,
      guideType: "pemilu101_step" as const,
      sortOrder: s.step,
      slug: `step-${s.id}`,
      title: s.title,
      description: s.description,
      icon: s.icon,
      tips: s.tips,
    })),
    antiHoaxTips: antiHoaxTips.map((t, i) => ({
      id: t.id,
      guideType: "anti_hoax_tip" as const,
      sortOrder: i + 1,
      slug: `hoax-${t.id}`,
      title: t.title,
      description: t.description,
      icon: t.icon,
      tips: [],
    })),
    source: "static" as const,
  });

  if (!isSupabaseConfigured()) {
    assertMockAllowed("panduan Pemilu 101");
    return staticResult();
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("election_guides")
      .select("id, guide_type, sort_order, slug, title, description, icon, tips")
      .eq("is_published", true)
      .order("sort_order", { ascending: true });

    if (error) {
      assertMockAllowed("panduan Pemilu 101", error.message);
      return staticResult();
    }

    const items: GuideItem[] = ((data ?? []) as unknown as AnyRow[]).map((r) => ({
      id: String(r.id),
      guideType: r.guide_type as GuideItem["guideType"],
      sortOrder: Number(r.sort_order ?? 0),
      slug: String(r.slug),
      title: String(r.title),
      description: String(r.description),
      icon: String(r.icon ?? ""),
      tips: Array.isArray(r.tips) ? (r.tips as string[]) : [],
    }));

    return {
      steps: items.filter((i) => i.guideType === "pemilu101_step"),
      antiHoaxTips: items.filter((i) => i.guideType === "anti_hoax_tip"),
      source: "supabase",
    };
  } catch (err) {
    assertMockAllowed("panduan Pemilu 101", err);
    return staticResult();
  }
}

export async function fetchQuizQuestions(): Promise<{
  questions: QuizQuestionItem[];
  source: "supabase" | "static";
}> {
  const catMap = new Map(quizCategories.map((c) => [c.id, c.label]));
  const staticResult = () => ({
    questions: quizQuestions.map((q) => ({
      id: q.id,
      slug: q.id,
      category: q.category,
      categoryLabel: catMap.get(q.category) ?? q.category,
      categoryIcon: q.categoryIcon,
      question: q.question,
      options: q.options,
    })),
    source: "static" as const,
  });

  if (!isSupabaseConfigured()) {
    assertMockAllowed("pertanyaan kuis");
    return staticResult();
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("quiz_questions")
      .select("id, slug, category, category_label, category_icon, question, options, sort_order")
      .eq("is_published", true)
      .order("sort_order", { ascending: true });

    if (error) {
      assertMockAllowed("pertanyaan kuis", error.message);
      return staticResult();
    }

    const questions: QuizQuestionItem[] = ((data ?? []) as unknown as AnyRow[]).map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      category: String(r.category),
      categoryLabel: String(r.category_label ?? r.category),
      categoryIcon: String(r.category_icon ?? ""),
      question: String(r.question),
      options: Array.isArray(r.options) ? (r.options as QuizOption[]) : [],
    }));

    return { questions, source: "supabase" };
  } catch (err) {
    assertMockAllowed("pertanyaan kuis", err);
    return staticResult();
  }
}

export async function fetchActiveNewsSources(): Promise<Source[]> {
  if (!isSupabaseConfigured()) {
    assertMockAllowed("daftar sumber publik");
    return [];
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("news_sources")
    .select("id, name, source_type, publisher, base_url, reliability_note")
    .eq("is_active", true)
    .order("name", { ascending: true });
  if (error) {
    assertMockAllowed("daftar sumber publik", error.message);
    return [];
  }
  return ((data ?? []) as unknown as AnyRow[]).map((ns) => ({
    id: String(ns.id),
    name: String(ns.name),
    url: String(ns.base_url ?? "#"),
    sourceType: (ns.source_type as SourceType) ?? "other",
    publisher: ns.publisher ? String(ns.publisher) : undefined,
    accessedAt: new Date().toISOString().slice(0, 10),
    reliabilityNote: ns.reliability_note ? String(ns.reliability_note) : undefined,
  }));
}

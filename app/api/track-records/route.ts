import { createClient } from "@/lib/supabase/server";
import { isMockFallbackAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { profiledCandidates } from "@/lib/data/candidates";
import {
  buildIlikeOr,
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalBoolean,
  optionalIsoDate,
  optionalString,
  parseBooleanParam,
  parseJsonBody,
  parsePagination,
  parseSort,
  requireString,
  totalPagesFor,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS = ["period_start", "occurrence_date", "created_at", "updated_at"] as const;
const CATEGORIES = [
  "achievement", "policy", "controversy", "legal_case",
  "education", "career", "organizational", "public_statement", "other",
] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "period_start", false);
  const personId = searchParams.get("person_id");
  const category = searchParams.get("category");
  const verificationStatus = searchParams.get("verification_status");
  const entryKind = searchParams.get("entry_kind");
  const q = (searchParams.get("q") ?? "").trim();
  const isPublished = parseBooleanParam(searchParams, "is_published");

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const all = profiledCandidates.flatMap((c) => [
      ...c.claims.map((cl) => ({ ...cl, entry_kind: "claim", person_name: c.name })),
      ...c.timeline.map((tl) => ({ ...tl, entry_kind: "timeline", person_name: c.name })),
    ]);
    const filtered = all.filter((item) => {
      if (personId && item.candidateId !== personId) return false;
      if (category && item.category !== category) return false;
      if (verificationStatus && item.verificationStatus !== verificationStatus) return false;
      if (entryKind && item.entry_kind !== entryKind) return false;
      if (q && !item.title.toLowerCase().includes(q.toLowerCase()) && !item.description.toLowerCase().includes(q.toLowerCase())) {
        return false;
      }
      return true;
    });
    return ok(filtered.slice(from, to + 1), {
      page,
      limit,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
      source: "static",
    });
  }

  if (personId && !isUuid(personId)) {
    return fail(400, "VALIDATION_ERROR", "Parameter 'person_id' harus berupa UUID valid.");
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("track_records")
      .select("*, persons(id, full_name, slug), track_record_sources(*, news_sources(*))", { count: "exact" })
      .order(field, { ascending, nullsFirst: false })
      .range(from, to);

    if (personId) query = query.eq("person_id", personId);
    if (category) query = query.eq("category", category);
    if (verificationStatus) query = query.eq("verification_status", verificationStatus);
    if (entryKind === "claim" || entryKind === "timeline") query = query.eq("entry_kind", entryKind);
    if (isPublished !== undefined) query = query.eq("is_published", isPublished);
    const orExpr = buildIlikeOr(["title", "description"], q);
    if (orExpr) query = query.or(orExpr);

    const { data, error, count } = await query;
    if (error) return handleSupabaseError(error);
    const total = count ?? data?.length ?? 0;

    return ok(data ?? [], {
      page,
      limit,
      total,
      totalPages: totalPagesFor(total, limit),
      source: "supabase",
    });
  } catch (e) {
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat rekam jejak.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const person_id = requireString(body, "person_id", 64);
  const title = requireString(body, "title", 300);
  const description = requireString(body, "description", 5000);
  const category = requireString(body, "category", 64);

  if (!person_id || !isUuid(person_id) || !title || !description || !category || !CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
    return fail(400, "VALIDATION_ERROR", `Field 'person_id' (UUID), 'title', 'description', dan 'category' (${CATEGORIES.join(", ")}) wajib valid.`);
  }

  const appointment_id = optionalString(body, "appointment_id", 64) ?? null;
  if (appointment_id && !isUuid(appointment_id)) {
    return fail(400, "VALIDATION_ERROR", "Field 'appointment_id' harus berupa UUID valid.");
  }

  const entry_kind = body.entry_kind === "timeline" ? "timeline" : "claim";
  const { data, error } = await auth.ctx.supabase
    .from("track_records")
    .insert({
      person_id,
      appointment_id,
      title,
      description,
      category,
      entry_kind,
      factual_status: optionalString(body, "factual_status", 32) ?? "confirmed",
      verification_status: optionalString(body, "verification_status", 32) ?? "unverified",
      occurrence_date: optionalIsoDate(body, "occurrence_date") ?? null,
      period_start: optionalIsoDate(body, "period_start") ?? null,
      period_end: optionalIsoDate(body, "period_end") ?? null,
      verification_note: optionalString(body, "verification_note", 2000) ?? null,
      is_published: optionalBoolean(body, "is_published") ?? false,
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "track_records",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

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
  sanitizeSearchTerm,
  totalPagesFor,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS = ["updated_at", "created_at", "title", "status"] as const;
const PROMISE_STATUSES = [
  "not_started", "in_progress", "partially_realized", "realized", "not_realized", "unverifiable",
] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "updated_at", false);
  const personId = searchParams.get("person_id");
  const status = searchParams.get("status");
  const sector = searchParams.get("sector");
  const q = (searchParams.get("q") ?? "").trim();
  const isPublished = parseBooleanParam(searchParams, "is_published");

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const all = profiledCandidates.flatMap((c) =>
      c.promises.map((p) => ({ ...p, person_name: c.name })),
    );
    const filtered = all.filter((p) => {
      if (personId && p.candidateId !== personId) return false;
      if (status && p.status !== status) return false;
      if (sector && p.sector.toLowerCase() !== sector.toLowerCase()) return false;
      if (q && !p.title.toLowerCase().includes(q.toLowerCase()) && !p.description.toLowerCase().includes(q.toLowerCase())) {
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
      .from("promises")
      .select(
        `*, persons(id, full_name, slug), promise_sources(*, news_sources(*)),
         promise_evidences(*, promise_evidence_sources(*, news_sources(*)))`,
        { count: "exact" },
      )
      .order(field, { ascending })
      .range(from, to);

    if (personId) query = query.eq("person_id", personId);
    if (status && PROMISE_STATUSES.includes(status as (typeof PROMISE_STATUSES)[number])) {
      query = query.eq("status", status);
    }
    if (sector) query = query.ilike("sector", sanitizeSearchTerm(sector));
    if (isPublished !== undefined) query = query.eq("is_published", isPublished);
    const orExpr = buildIlikeOr(["title", "description", "sector"], q);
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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat janji politik.");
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
  if (!person_id || !isUuid(person_id) || !title || !description) {
    return fail(400, "VALIDATION_ERROR", "Field 'person_id' (UUID), 'title', dan 'description' wajib diisi.");
  }

  const candidacy_id = optionalString(body, "candidacy_id", 64) ?? null;
  if (candidacy_id && !isUuid(candidacy_id)) {
    return fail(400, "VALIDATION_ERROR", "Field 'candidacy_id' harus berupa UUID valid.");
  }

  const status =
    typeof body.status === "string" && PROMISE_STATUSES.includes(body.status as (typeof PROMISE_STATUSES)[number])
      ? body.status
      : "not_started";

  const { data, error } = await auth.ctx.supabase
    .from("promises")
    .insert({
      person_id,
      candidacy_id,
      title,
      description,
      sector: optionalString(body, "sector", 120) ?? null,
      target: optionalString(body, "target", 500) ?? null,
      status,
      target_date: optionalIsoDate(body, "target_date") ?? null,
      is_published: optionalBoolean(body, "is_published") ?? false,
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "promises",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

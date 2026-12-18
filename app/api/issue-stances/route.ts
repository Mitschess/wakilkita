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

const ALLOWED_SORTS = ["updated_at", "created_at", "statement_date", "stance"] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "updated_at", false);
  const personId = searchParams.get("person_id");
  const issueId = searchParams.get("issue_id");
  const verificationStatus = searchParams.get("verification_status");
  const isPublished = parseBooleanParam(searchParams, "is_published");
  const q = (searchParams.get("q") ?? "").trim();

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const all = profiledCandidates.flatMap((c) =>
      (c.issueStances ?? []).map((st) => ({ ...st, person_id: c.id, person_name: c.name })),
    );
    const filtered = all.filter((s) => {
      if (personId && s.person_id !== personId) return false;
      if (issueId && s.issueId !== issueId) return false;
      if (q && !s.stance.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
    return ok(filtered.slice(from, to + 1), {
      page,
      limit,
      total: filtered.length,
      totalPages: totalPagesFor(filtered.length, limit),
      source: "static",
    });
  }

  if ((personId && !isUuid(personId)) || (issueId && !isUuid(issueId))) {
    return fail(400, "VALIDATION_ERROR", "Parameter 'person_id' / 'issue_id' harus berupa UUID valid.");
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("issue_stances")
      .select(
        "*, persons(id, full_name, slug, photo_url), issues(id, slug, title, category), issue_stance_sources(*, news_sources(*))",
        { count: "exact" },
      )
      .order(field, { ascending, nullsFirst: false })
      .range(from, to);

    if (personId) query = query.eq("person_id", personId);
    if (issueId) query = query.eq("issue_id", issueId);
    if (verificationStatus) query = query.eq("verification_status", verificationStatus);
    if (isPublished !== undefined) query = query.eq("is_published", isPublished);
    const orExpr = buildIlikeOr(["stance", "description"], q);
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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat sikap isu.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const person_id = requireString(body, "person_id", 64);
  const issue_id = requireString(body, "issue_id", 64);
  const stance = requireString(body, "stance", 300);
  if (!person_id || !isUuid(person_id) || !issue_id || !isUuid(issue_id) || !stance) {
    return fail(400, "VALIDATION_ERROR", "Field 'person_id' (UUID), 'issue_id' (UUID), dan 'stance' wajib diisi.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("issue_stances")
    .insert({
      person_id,
      issue_id,
      stance,
      description: optionalString(body, "description", 3000) ?? null,
      statement_date: optionalIsoDate(body, "statement_date") ?? null,
      verification_status: optionalString(body, "verification_status", 32) ?? "unverified",
      is_published: optionalBoolean(body, "is_published") ?? false,
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "issue_stances",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

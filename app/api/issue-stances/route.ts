import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { profiledCandidates } from "@/lib/data/candidates";
import {
  fail,
  handleSupabaseError,
  isUuid,
  ok,
  optionalBoolean,
  optionalIsoDate,
  optionalString,
  parseJsonBody,
  parsePagination,
  requireString,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const personId = searchParams.get("person_id");
  const issueId = searchParams.get("issue_id");

  if (!isSupabaseConfigured()) {
    const all = profiledCandidates.flatMap((c) =>
      (c.issueStances ?? []).map((st) => ({ ...st, person_id: c.id, person_name: c.name })),
    );
    const filtered = all.filter((s) => {
      if (personId && s.person_id !== personId) return false;
      if (issueId && s.issueId !== issueId) return false;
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

  try {
    const supabase = await createClient();
    let query = supabase
      .from("issue_stances")
      .select(
        "*, persons(id, full_name, slug, photo_url), issues(id, slug, title, category), issue_stance_sources(*, news_sources(*))",
        { count: "exact" },
      )
      .order("updated_at", { ascending: false })
      .range(from, to);

    if (personId && isUuid(personId)) query = query.eq("person_id", personId);
    if (issueId && isUuid(issueId)) query = query.eq("issue_id", issueId);

    const { data, error, count } = await query;
    if (error) return handleSupabaseError(error);
    const total = count ?? data?.length ?? 0;

    return ok(data ?? [], {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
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

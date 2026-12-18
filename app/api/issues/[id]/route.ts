import { createClient } from "@/lib/supabase/server";
import { isMockFallbackAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { strategicIssues } from "@/lib/data/issues";
import {
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalBoolean,
  optionalString,
  parseJsonBody,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const found = strategicIssues.find((i) => i.slug === id || i.id === id);
    if (!found) return fail(404, "NOT_FOUND", "Isu tidak ditemukan.");
    return ok(found, { source: "static" });
  }

  try {
    const supabase = await createClient();
    const matchCol = isUuid(id) ? "id" : "slug";
    const { data, error } = await supabase
      .from("issues")
      .select(
        `*, issue_sources(*, news_sources(*)),
         issue_stances(*, persons(id, full_name, slug, photo_url), issue_stance_sources(*, news_sources(*)))`,
      )
      .eq(matchCol, id)
      .maybeSingle();

    if (error) return handleSupabaseError(error);
    if (!data) return fail(404, "NOT_FOUND", "Isu tidak ditemukan.");

    return ok(data, { source: "supabase" });
  } catch (e) {
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat detail isu.");
  }
}

export async function PATCH(req: Request, { params }: Params) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID harus berupa UUID valid.");

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const { data: existing, error: fetchErr } = await auth.ctx.supabase
    .from("issues")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Isu tidak ditemukan.");

  const patch: Record<string, unknown> = {};
  for (const f of ["title", "slug", "category", "summary", "description", "context", "related_law"] as const) {
    const v = optionalString(body, f);
    if (v !== undefined) patch[f] = v;
  }
  if (Array.isArray(body.sub_issues)) patch.sub_issues = body.sub_issues;
  const isPublished = optionalBoolean(body, "is_published");
  if (isPublished !== undefined) patch.is_published = isPublished;

  if (Object.keys(patch).length === 0) {
    return fail(400, "EMPTY_PATCH", "Tidak ada field valid untuk diperbarui.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("issues")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "update",
    tableName: "issues",
    recordId: id,
    oldData: existing,
    newData: data,
  });

  return ok(data, { source: "supabase" });
}

export async function DELETE(_req: Request, { params }: Params) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID harus berupa UUID valid.");

  const { data: existing, error: fetchErr } = await auth.ctx.supabase
    .from("issues")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Isu tidak ditemukan.");

  const { error } = await auth.ctx.supabase.from("issues").delete().eq("id", id);
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "delete",
    tableName: "issues",
    recordId: id,
    oldData: existing,
  });

  return ok({ deleted: true, id }, { source: "supabase" });
}

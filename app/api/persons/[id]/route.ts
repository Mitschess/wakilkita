import { createClient } from "@/lib/supabase/server";
import { isMockFallbackAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { getCandidateBySlug, mockCandidates } from "@/lib/data/candidates";
import {
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalBoolean,
  optionalIsoDate,
  optionalString,
  optionalStringArray,
  parseJsonBody,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const found = getCandidateBySlug(id) ?? mockCandidates.find((c) => c.id === id);
    if (!found) return fail(404, "NOT_FOUND", "Tokoh tidak ditemukan.");
    return ok(found, { source: "static" });
  }

  try {
    const supabase = await createClient();
    const matchCol = isUuid(id) ? "id" : "slug";
    const { data, error } = await supabase
      .from("persons")
      .select(
        `
        *,
        candidacies (
          *,
          parties (*),
          elections (*),
          constituencies (*)
        ),
        appointments (
          *,
          positions (*),
          organizations (*),
          regions (*)
        ),
        track_records (*, track_record_sources (*, news_sources (*))),
        promises (*, promise_sources (*, news_sources (*)), promise_evidences (*, promise_evidence_sources (*, news_sources (*)))),
        performance_metrics (*, performance_metric_sources (*, news_sources (*))),
        issue_stances (*, issues (*), issue_stance_sources (*, news_sources (*)))
      `,
      )
      .eq(matchCol, id)
      .maybeSingle();

    if (error) return handleSupabaseError(error);
    if (!data) return fail(404, "NOT_FOUND", "Tokoh tidak ditemukan.");

    return ok(data, { source: "supabase" });
  } catch (e) {
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat detail tokoh.");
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
    .from("persons")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Tokoh tidak ditemukan.");

  const patch: Record<string, unknown> = {};
  const strFields = ["full_name", "slug", "photo_url", "biography", "birth_place", "public_profile_url"] as const;
  for (const f of strFields) {
    const v = optionalString(body, f);
    if (v !== undefined) patch[f] = v;
  }
  const birthDate = optionalIsoDate(body, "birth_date");
  if (birthDate !== undefined) patch.birth_date = birthDate;

  const arrFields = ["aliases", "education", "occupation", "organizations", "public_positions"] as const;
  for (const f of arrFields) {
    const v = optionalStringArray(body, f);
    if (v !== undefined) patch[f] = v;
  }

  if (body.profile_depth === "full" || body.profile_depth === "directory") {
    patch.profile_depth = body.profile_depth;
  }
  const isPublished = optionalBoolean(body, "is_published");
  if (isPublished !== undefined) patch.is_published = isPublished;

  if (Object.keys(patch).length === 0) {
    return fail(400, "EMPTY_PATCH", "Tidak ada field valid untuk diperbarui.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("persons")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "update",
    tableName: "persons",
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
    .from("persons")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Tokoh tidak ditemukan.");

  const { error } = await auth.ctx.supabase.from("persons").delete().eq("id", id);
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "delete",
    tableName: "persons",
    recordId: id,
    oldData: existing,
  });

  return ok({ deleted: true, id }, { source: "supabase" });
}

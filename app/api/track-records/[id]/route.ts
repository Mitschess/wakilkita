import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  fail,
  handleSupabaseError,
  isUuid,
  ok,
  optionalBoolean,
  optionalIsoDate,
  optionalString,
  parseJsonBody,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  if (!isSupabaseConfigured()) {
    return fail(503, "SUPABASE_NOT_CONFIGURED", "Supabase belum dikonfigurasi di .env.local.");
  }

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID harus berupa UUID valid.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("track_records")
    .select("*, persons(id, full_name, slug), track_record_sources(*, news_sources(*))")
    .eq("id", id)
    .maybeSingle();

  if (error) return handleSupabaseError(error);
  if (!data) return fail(404, "NOT_FOUND", "Rekam jejak tidak ditemukan.");

  return ok(data, { source: "supabase" });
}

export async function PATCH(req: Request, { params }: Params) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID harus berupa UUID valid.");

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const { data: existing, error: fetchErr } = await auth.ctx.supabase
    .from("track_records")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Rekam jejak tidak ditemukan.");

  const patch: Record<string, unknown> = {};
  for (const f of ["title", "description", "category", "factual_status", "verification_status", "verification_note", "entry_kind"] as const) {
    const v = optionalString(body, f);
    if (v !== undefined) patch[f] = v;
  }
  for (const f of ["occurrence_date", "period_start", "period_end"] as const) {
    const v = optionalIsoDate(body, f);
    if (v !== undefined) patch[f] = v;
  }
  const isPublished = optionalBoolean(body, "is_published");
  if (isPublished !== undefined) patch.is_published = isPublished;
  if (patch.verification_status === "verified" || patch.verification_status === "partially_verified") {
    patch.verified_at = new Date().toISOString();
  }

  if (Object.keys(patch).length === 0) {
    return fail(400, "EMPTY_PATCH", "Tidak ada field valid untuk diperbarui.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("track_records")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "update",
    tableName: "track_records",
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
    .from("track_records")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Rekam jejak tidak ditemukan.");

  const { error } = await auth.ctx.supabase.from("track_records").delete().eq("id", id);
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "delete",
    tableName: "track_records",
    recordId: id,
    oldData: existing,
  });

  return ok({ deleted: true, id }, { source: "supabase" });
}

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
    .from("appointments")
    .select("*, persons(id, full_name, slug), positions(*), organizations(*), regions(*)")
    .eq("id", id)
    .maybeSingle();

  if (error) return handleSupabaseError(error);
  if (!data) return fail(404, "NOT_FOUND", "Data jabatan tidak ditemukan.");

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
    .from("appointments")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Data jabatan tidak ditemukan.");

  const patch: Record<string, unknown> = {};
  const startDate = optionalIsoDate(body, "start_date");
  if (startDate !== undefined) patch.start_date = startDate;
  const endDate = optionalIsoDate(body, "end_date");
  if (endDate !== undefined) patch.end_date = endDate;
  const isActing = optionalBoolean(body, "is_acting");
  if (isActing !== undefined) patch.is_acting = isActing;
  const isPublished = optionalBoolean(body, "is_published");
  if (isPublished !== undefined) patch.is_published = isPublished;
  const status = optionalString(body, "appointment_status", 32);
  if (status !== undefined) patch.appointment_status = status;
  const ref = optionalString(body, "appointment_reference", 1000);
  if (ref !== undefined) patch.appointment_reference = ref;
  const notes = optionalString(body, "notes", 2000);
  if (notes !== undefined) patch.notes = notes;
  if (body.details && typeof body.details === "object") patch.details = body.details;

  if (Object.keys(patch).length === 0) {
    return fail(400, "EMPTY_PATCH", "Tidak ada field valid untuk diperbarui.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("appointments")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "update",
    tableName: "appointments",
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
    .from("appointments")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Data jabatan tidak ditemukan.");

  const { error } = await auth.ctx.supabase.from("appointments").delete().eq("id", id);
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "delete",
    tableName: "appointments",
    recordId: id,
    oldData: existing,
  });

  return ok({ deleted: true, id }, { source: "supabase" });
}

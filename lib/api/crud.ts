import "server-only";
import { requireStaff, writeAuditLog } from "./auth";
import { fail, handleSupabaseError, isUuid, ok, parseJsonBody } from "./http";

export async function handlePatchById(options: {
  req: Request;
  id: string;
  table: string;
  notFoundMessage: string;
  buildPatch: (body: Record<string, unknown>, existing: Record<string, unknown>) =>
    | { ok: true; patch: Record<string, unknown> }
    | { ok: false; code: string; message: string };
  select?: string;
}) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  if (!isUuid(options.id)) {
    return fail(400, "INVALID_ID", "ID harus berupa UUID valid.");
  }

  const body = await parseJsonBody(options.req);
  if (!body) {
    return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");
  }

  const { data: existing, error: fetchErr } = await auth.ctx.supabase
    .from(options.table)
    .select("*")
    .eq("id", options.id)
    .maybeSingle();

  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", options.notFoundMessage);

  const built = options.buildPatch(body, existing as Record<string, unknown>);
  if (!built.ok) {
    return fail(400, built.code, built.message);
  }
  if (Object.keys(built.patch).length === 0) {
    return fail(400, "EMPTY_PATCH", "Tidak ada field valid untuk diperbarui.");
  }

  const { data, error } = await auth.ctx.supabase
    .from(options.table)
    .update(built.patch)
    .eq("id", options.id)
    .select(options.select ?? "*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "update",
    tableName: options.table,
    recordId: options.id,
    oldData: existing,
    newData: data,
  });

  return ok(data, { source: "supabase" });
}

export async function handleDeleteById(options: {
  id: string;
  table: string;
  notFoundMessage: string;
}) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  if (!isUuid(options.id)) {
    return fail(400, "INVALID_ID", "ID harus berupa UUID valid.");
  }

  const { data: existing, error: fetchErr } = await auth.ctx.supabase
    .from(options.table)
    .select("*")
    .eq("id", options.id)
    .maybeSingle();

  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", options.notFoundMessage);

  const { error } = await auth.ctx.supabase.from(options.table).delete().eq("id", options.id);
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "delete",
    tableName: options.table,
    recordId: options.id,
    oldData: existing,
  });

  return ok({ deleted: true, id: options.id }, { source: "supabase" });
}

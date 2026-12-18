import { requireStaff, writeAuditLog } from "@/lib/api/auth";
import {
  fail,
  handleSupabaseError,
  isUuid,
  ok,
  optionalBoolean,
  optionalNumber,
  optionalString,
  parseJsonBody,
} from "@/lib/api/http";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID harus berupa UUID valid.");

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  if (body.kind === "feed") {
    const patch: Record<string, unknown> = {};
    for (const f of ["feed_url", "feed_type", "last_fetch_status"] as const) {
      const v = optionalString(body, f);
      if (v !== undefined) patch[f] = v;
    }
    const interval = optionalNumber(body, "fetch_interval_minutes");
    if (interval !== undefined) patch.fetch_interval_minutes = interval;
    const isActive = optionalBoolean(body, "is_active");
    if (isActive !== undefined) patch.is_active = isActive;

    const { data, error } = await auth.ctx.supabase
      .from("source_feeds")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    if (error) return handleSupabaseError(error);

    await writeAuditLog({
      actorId: auth.ctx.userId,
      action: "update",
      tableName: "source_feeds",
      recordId: id,
      newData: data,
    });
    return ok(data);
  }

  const { data: existing, error: fetchErr } = await auth.ctx.supabase
    .from("news_sources")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Sumber berita tidak ditemukan.");

  const patch: Record<string, unknown> = {};
  for (const f of ["name", "source_type", "publisher", "base_url", "reliability_note"] as const) {
    const v = optionalString(body, f);
    if (v !== undefined) patch[f] = v;
  }
  const sourceLevel = optionalNumber(body, "source_level");
  if (sourceLevel !== undefined) patch.source_level = sourceLevel;
  const isActive = optionalBoolean(body, "is_active");
  if (isActive !== undefined) patch.is_active = isActive;

  if (Object.keys(patch).length === 0) {
    return fail(400, "EMPTY_PATCH", "Tidak ada field valid untuk diperbarui.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("news_sources")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "update",
    tableName: "news_sources",
    recordId: id,
    oldData: existing,
    newData: data,
  });

  return ok(data);
}

export async function DELETE(req: Request, { params }: Params) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID harus berupa UUID valid.");

  const { searchParams } = new URL(req.url);
  if (searchParams.get("kind") === "feed") {
    const { error } = await auth.ctx.supabase.from("source_feeds").delete().eq("id", id);
    if (error) return handleSupabaseError(error);
    await writeAuditLog({
      actorId: auth.ctx.userId,
      action: "delete",
      tableName: "source_feeds",
      recordId: id,
    });
    return ok({ deleted: true, id });
  }

  const { data: existing, error: fetchErr } = await auth.ctx.supabase
    .from("news_sources")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Sumber berita tidak ditemukan.");

  const { error } = await auth.ctx.supabase.from("news_sources").delete().eq("id", id);
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "delete",
    tableName: "news_sources",
    recordId: id,
    oldData: existing,
  });

  return ok({ deleted: true, id });
}

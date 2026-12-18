import { createClient } from "@/lib/supabase/server";
import { isMockFallbackAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { getPartyBySlug, mockParties } from "@/lib/data/parties";
import {
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalNumber,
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
    const found = getPartyBySlug(id) ?? mockParties.find((p) => p.id === id);
    if (!found) return fail(404, "NOT_FOUND", "Partai tidak ditemukan.");
    return ok(found, { source: "static" });
  }

  try {
    const supabase = await createClient();
    const matchCol = isUuid(id) ? "id" : "slug";
    const { data, error } = await supabase
      .from("parties")
      .select("*, party_track_records(*), party_election_results(*)")
      .eq(matchCol, id)
      .maybeSingle();

    if (error) return handleSupabaseError(error);
    if (!data) return fail(404, "NOT_FOUND", "Partai tidak ditemukan.");

    return ok(data, { source: "supabase" });
  } catch (e) {
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat detail partai.");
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
    .from("parties")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Partai tidak ditemukan.");

  const patch: Record<string, unknown> = {};
  const strFields = [
    "name", "short_name", "slug", "color", "secondary_color", "logo_url",
    "website_url", "chairman", "spectrum", "description", "vision", "head_office", "member_count",
  ] as const;
  for (const f of strFields) {
    const v = optionalString(body, f);
    if (v !== undefined) patch[f] = v;
  }
  const numFields = ["founded_year", "dpr_seats_2024"] as const;
  for (const f of numFields) {
    const v = optionalNumber(body, f);
    if (v !== undefined) patch[f] = v;
  }
  const arrFields = ["ideology", "mission", "key_programs", "focus_areas"] as const;
  for (const f of arrFields) {
    const v = optionalStringArray(body, f);
    if (v !== undefined) patch[f] = v;
  }

  if (Object.keys(patch).length === 0) {
    return fail(400, "EMPTY_PATCH", "Tidak ada field valid untuk diperbarui.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("parties")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "update",
    tableName: "parties",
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
    .from("parties")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Partai tidak ditemukan.");

  const { error } = await auth.ctx.supabase.from("parties").delete().eq("id", id);
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "delete",
    tableName: "parties",
    recordId: id,
    oldData: existing,
  });

  return ok({ deleted: true, id }, { source: "supabase" });
}

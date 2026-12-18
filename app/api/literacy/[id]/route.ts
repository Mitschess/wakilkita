import { requireStaff, writeAuditLog } from "@/lib/api/auth";
import {
  fail,
  handleSupabaseError,
  isUuid,
  ok,
  optionalBoolean,
  optionalNumber,
  optionalString,
  optionalStringArray,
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

  if (body.kind === "glossary") {
    const patch: Record<string, unknown> = {};
    for (const f of ["term", "slug", "definition"] as const) {
      const v = optionalString(body, f);
      if (v !== undefined) patch[f] = v;
    }
    const rel = optionalStringArray(body, "related_terms");
    if (rel !== undefined) patch.related_terms = rel;
    const isPub = optionalBoolean(body, "is_published");
    if (isPub !== undefined) patch.is_published = isPub;

    const { data, error } = await auth.ctx.supabase
      .from("glossary_terms")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    if (error) return handleSupabaseError(error);

    await writeAuditLog({
      actorId: auth.ctx.userId,
      action: "update",
      tableName: "glossary_terms",
      recordId: id,
      newData: data,
    });
    return ok(data);
  }

  const patch: Record<string, unknown> = {};
  for (const f of ["title", "slug", "excerpt", "content", "category", "author_name"] as const) {
    const v = optionalString(body, f);
    if (v !== undefined) patch[f] = v;
  }
  const rt = optionalNumber(body, "read_time_minutes");
  if (rt !== undefined) patch.read_time_minutes = rt;
  const tags = optionalStringArray(body, "tags");
  if (tags !== undefined) patch.tags = tags;
  const isPub = optionalBoolean(body, "is_published");
  if (isPub !== undefined) patch.is_published = isPub;

  if (Object.keys(patch).length === 0) {
    return fail(400, "EMPTY_PATCH", "Tidak ada field valid untuk diperbarui.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("literacy_articles")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "update",
    tableName: "literacy_articles",
    recordId: id,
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
  const table = searchParams.get("kind") === "glossary" ? "glossary_terms" : "literacy_articles";

  const { error } = await auth.ctx.supabase.from(table).delete().eq("id", id);
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "delete",
    tableName: table,
    recordId: id,
  });

  return ok({ deleted: true, id });
}

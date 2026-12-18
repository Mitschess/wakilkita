import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { OFFICE_KIND_LABELS } from "@/lib/data/officials";
import {
  fail,
  handleSupabaseError,
  ok,
  optionalBoolean,
  optionalString,
  parseJsonBody,
  parsePagination,
  requireString,
  slugifyText,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 50, 100);
  const q = (searchParams.get("q") ?? "").trim();

  if (!isSupabaseConfigured()) {
    const items = Object.entries(OFFICE_KIND_LABELS)
      .map(([slug, name]) => ({ id: slug, slug, name, is_elected: true }))
      .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
    return ok(items.slice(from, to + 1), {
      page,
      limit,
      total: items.length,
      totalPages: 1,
      source: "static",
    });
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("positions")
      .select("*", { count: "exact" })
      .order("name", { ascending: true })
      .range(from, to);

    if (q) query = query.ilike("name", `%${q}%`);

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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat jabatan.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const name = requireString(body, "name", 200);
  if (!name) return fail(400, "VALIDATION_ERROR", "Field 'name' wajib diisi.");

  const { data, error } = await auth.ctx.supabase
    .from("positions")
    .insert({
      name,
      slug: optionalString(body, "slug", 120) || slugifyText(name),
      position_level: optionalString(body, "position_level", 64) ?? null,
      position_type: optionalString(body, "position_type", 64) ?? null,
      description: optionalString(body, "description", 2000) ?? null,
      is_elected: optionalBoolean(body, "is_elected") ?? false,
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "positions",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

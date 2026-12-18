import { createClient } from "@/lib/supabase/server";
import { isMockFallbackAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { OFFICE_KIND_LABELS } from "@/lib/data/officials";
import {
  buildIlikeOr,
  fail,
  handleSupabaseError,
  mockDisabledResponse,
  ok,
  optionalBoolean,
  optionalString,
  parseBooleanParam,
  parseJsonBody,
  parsePagination,
  parseSort,
  requireString,
  slugifyText,
  totalPagesFor,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS = ["name", "position_level", "created_at"] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 50, 100);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "name", true);
  const q = (searchParams.get("q") ?? "").trim();
  const level = searchParams.get("position_level");
  const isElected = parseBooleanParam(searchParams, "is_elected");

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const items = Object.entries(OFFICE_KIND_LABELS)
      .map(([slug, name]) => ({ id: slug, slug, name, is_elected: true }))
      .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
    return ok(items.slice(from, to + 1), {
      page,
      limit,
      total: items.length,
      totalPages: totalPagesFor(items.length, limit),
      source: "static",
    });
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("positions")
      .select("*", { count: "exact" })
      .order(field, { ascending })
      .range(from, to);

    if (level) query = query.eq("position_level", level);
    if (isElected !== undefined) query = query.eq("is_elected", isElected);
    const orExpr = buildIlikeOr(["name", "slug", "position_level"], q);
    if (orExpr) query = query.or(orExpr);

    const { data, error, count } = await query;
    if (error) return handleSupabaseError(error);
    const total = count ?? data?.length ?? 0;

    return ok(data ?? [], {
      page,
      limit,
      total,
      totalPages: totalPagesFor(total, limit),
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

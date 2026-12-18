import { createClient } from "@/lib/supabase/server";
import { isMockFallbackAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { mockCandidates } from "@/lib/data/candidates";
import {
  buildIlikeOr,
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalString,
  parseJsonBody,
  parsePagination,
  parseSort,
  requireString,
  totalPagesFor,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS = ["name", "region_type", "created_at"] as const;
const REGION_TYPES = ["country", "province", "regency", "city", "district", "village"] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 50, 200);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "name", true);
  const q = (searchParams.get("q") ?? "").trim();
  const regionType = searchParams.get("region_type");
  const parentId = searchParams.get("parent_id");

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const provinces = Array.from(new Set(mockCandidates.map((c) => c.constituency.province)))
      .sort((a, b) => a.localeCompare(b, "id"))
      .filter((p) => !q || p.toLowerCase().includes(q.toLowerCase()))
      .map((name, i) => ({ id: `prov-${i + 1}`, name, region_type: "province", parent_id: null }));
    const total = provinces.length;
    return ok(provinces.slice(from, to + 1), {
      page,
      limit,
      total,
      totalPages: totalPagesFor(total, limit),
      source: "static",
    });
  }

  if (parentId && !isUuid(parentId)) {
    return fail(400, "VALIDATION_ERROR", "Parameter 'parent_id' harus berupa UUID valid.");
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("regions")
      .select("*", { count: "exact" })
      .order(field, { ascending })
      .range(from, to);

    if (regionType) query = query.eq("region_type", regionType);
    if (parentId) query = query.eq("parent_id", parentId);
    const orExpr = buildIlikeOr(["name", "official_code"], q);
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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat wilayah.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const name = requireString(body, "name", 200);
  const region_type = requireString(body, "region_type", 32);
  if (!name || !region_type || !REGION_TYPES.includes(region_type as (typeof REGION_TYPES)[number])) {
    return fail(400, "VALIDATION_ERROR", `Field 'name' dan 'region_type' (${REGION_TYPES.join(", ")}) wajib valid.`);
  }

  const parent_id = optionalString(body, "parent_id", 64) ?? null;
  if (parent_id && !isUuid(parent_id)) {
    return fail(400, "VALIDATION_ERROR", "Field 'parent_id' harus berupa UUID valid.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("regions")
    .insert({
      name,
      region_type,
      parent_id,
      official_code: optionalString(body, "official_code", 64) ?? null,
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "regions",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

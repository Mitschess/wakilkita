import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  buildIlikeOr,
  fail,
  handleSupabaseError,
  isUuid,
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

const ALLOWED_SORTS = ["name", "organization_type", "created_at"] as const;

export async function GET(req: Request) {
  if (!isSupabaseConfigured()) return mockDisabledResponse();

  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 50, 200);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "name", true);
  const q = (searchParams.get("q") ?? "").trim();
  const orgType = searchParams.get("organization_type");
  const isActive = parseBooleanParam(searchParams, "is_active");

  try {
    const supabase = await createClient();
    let query = supabase
      .from("organizations")
      .select("*, regions(id, name, region_type)", { count: "exact" })
      .order(field, { ascending })
      .range(from, to);

    if (orgType) query = query.eq("organization_type", orgType);
    if (isActive !== undefined) query = query.eq("is_active", isActive);
    const orExpr = buildIlikeOr(["name", "slug", "organization_type"], q);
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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat lembaga.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const name = requireString(body, "name", 200);
  const organization_type = requireString(body, "organization_type", 64);
  if (!name || !organization_type) {
    return fail(400, "VALIDATION_ERROR", "Field 'name' dan 'organization_type' wajib diisi.");
  }

  const region_id = optionalString(body, "region_id", 64) ?? null;
  const parent_id = optionalString(body, "parent_id", 64) ?? null;
  if ((region_id && !isUuid(region_id)) || (parent_id && !isUuid(parent_id))) {
    return fail(400, "VALIDATION_ERROR", "Field 'region_id' / 'parent_id' harus berupa UUID valid.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("organizations")
    .insert({
      name,
      slug: optionalString(body, "slug", 140) || slugifyText(name),
      organization_type,
      region_id,
      parent_id,
      description: optionalString(body, "description", 2000) ?? null,
      website_url: optionalString(body, "website_url", 500) ?? null,
      is_active: optionalBoolean(body, "is_active") ?? true,
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "organizations",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

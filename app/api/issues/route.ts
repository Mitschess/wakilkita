import { createClient } from "@/lib/supabase/server";
import { isMockFallbackAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { strategicIssues } from "@/lib/data/issues";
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

const ALLOWED_SORTS = ["title", "created_at", "updated_at"] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "title", true);
  const q = (searchParams.get("q") ?? "").trim();
  const category = searchParams.get("category");
  const isPublished = parseBooleanParam(searchParams, "is_published");

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const ql = q.toLowerCase();
    const filtered = strategicIssues.filter((i) => {
      if (ql && !i.title.toLowerCase().includes(ql) && !i.summary.toLowerCase().includes(ql)) {
        return false;
      }
      return true;
    });
    return ok(filtered.slice(from, to + 1), {
      page,
      limit,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
      source: "static",
    });
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("issues")
      .select("*, issue_sources(*, news_sources(*))", { count: "exact" })
      .order(field, { ascending })
      .range(from, to);

    if (category) query = query.eq("category", category);
    if (isPublished !== undefined) query = query.eq("is_published", isPublished);
    const orExpr = buildIlikeOr(["title", "summary", "description"], q);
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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat isu strategis.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const title = requireString(body, "title", 200);
  if (!title) return fail(400, "VALIDATION_ERROR", "Field 'title' wajib diisi.");

  const { data, error } = await auth.ctx.supabase
    .from("issues")
    .insert({
      title,
      slug: optionalString(body, "slug", 160) || slugifyText(title),
      category: optionalString(body, "category", 100) ?? null,
      summary: optionalString(body, "summary", 1000) ?? null,
      description: optionalString(body, "description", 5000) ?? null,
      context: optionalString(body, "context", 5000) ?? null,
      related_law: optionalString(body, "related_law", 500) ?? null,
      sub_issues: Array.isArray(body.sub_issues) ? body.sub_issues : [],
      is_published: optionalBoolean(body, "is_published") ?? false,
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "issues",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

import { requireAdmin, requireStaff, writeAuditLog } from "@/lib/api/auth";
import {
  buildIlikeOr,
  fail,
  handleSupabaseError,
  isUuid,
  ok,
  optionalBoolean,
  optionalNumber,
  optionalString,
  parseJsonBody,
  parsePagination,
  requireString,
  totalPagesFor,
} from "@/lib/api/http";

export const dynamic = "force-dynamic";

const SOURCE_TYPES = [
  "government",
  "state_institution",
  "public_document",
  "media",
  "civil_society",
  "candidate_statement",
  "other",
] as const;

export async function GET(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 50, 100);
  const q = (searchParams.get("q") ?? "").trim();

  let query = auth.ctx.supabase
    .from("news_sources")
    .select("*, source_feeds(*)", { count: "exact" })
    .order("name", { ascending: true })
    .range(from, to);

  const orExpr = buildIlikeOr(["name", "publisher", "base_url"], q);
  if (orExpr) query = query.or(orExpr);

  const { data, error, count } = await query;
  if (error) return handleSupabaseError(error);

  const total = count ?? data?.length ?? 0;
  return ok(data ?? [], {
    page,
    limit,
    total,
    totalPages: totalPagesFor(total, limit),
  });
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  // Dukungan tambah feed langsung ke sumber yang sudah ada
  if (body.kind === "feed") {
    const news_source_id = requireString(body, "news_source_id", 64);
    const feed_url = requireString(body, "feed_url", 1000);
    const feed_type = requireString(body, "feed_type", 32);
    if (!news_source_id || !isUuid(news_source_id) || !feed_url || !feed_type) {
      return fail(400, "VALIDATION_ERROR", "Field 'news_source_id' (UUID), 'feed_url', dan 'feed_type' wajib diisi.");
    }

    const { data, error } = await auth.ctx.supabase
      .from("source_feeds")
      .insert({
        news_source_id,
        feed_url,
        feed_type,
        fetch_interval_minutes: optionalNumber(body, "fetch_interval_minutes") ?? 60,
        is_active: optionalBoolean(body, "is_active") ?? true,
      })
      .select("*")
      .single();

    if (error) return handleSupabaseError(error);

    await writeAuditLog({
      actorId: auth.ctx.userId,
      action: "create",
      tableName: "source_feeds",
      recordId: data.id,
      newData: data,
    });

    return ok(data, undefined, 201);
  }

  const name = requireString(body, "name", 200);
  const source_type = requireString(body, "source_type", 64);
  if (!name || !source_type || !SOURCE_TYPES.includes(source_type as (typeof SOURCE_TYPES)[number])) {
    return fail(400, "VALIDATION_ERROR", `Field 'name' dan 'source_type' (${SOURCE_TYPES.join(", ")}) wajib valid.`);
  }

  const sourceLevel = optionalNumber(body, "source_level");
  const { data, error } = await auth.ctx.supabase
    .from("news_sources")
    .insert({
      name,
      source_type,
      publisher: optionalString(body, "publisher", 200) ?? name,
      base_url: optionalString(body, "base_url", 500) ?? null,
      source_level: sourceLevel && sourceLevel >= 1 && sourceLevel <= 5 ? sourceLevel : 3,
      reliability_note: optionalString(body, "reliability_note", 1000) ?? null,
      is_active: optionalBoolean(body, "is_active") ?? true,
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "news_sources",
    recordId: data.id,
    newData: data,
  });

  return ok(data, undefined, 201);
}

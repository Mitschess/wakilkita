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
  optionalIsoDate,
  optionalNumber,
  optionalString,
  parseJsonBody,
  parsePagination,
  parseSort,
  requireString,
  totalPagesFor,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS = ["year", "name", "created_at"] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 30, 100);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "year", false);
  const year = searchParams.get("year");
  const type = searchParams.get("type");
  const q = (searchParams.get("q") ?? "").trim();

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const map = new Map<string, { id: string; name: string; election_type: string; year: number }>();
    for (const c of mockCandidates) {
      const key = `${c.election.name}|${c.election.year}`;
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          name: c.election.name,
          election_type: c.election.type,
          year: c.election.year,
        });
      }
    }
    const items = [...map.values()].filter((e) => {
      if (year && e.year !== Number(year)) return false;
      if (type && e.election_type.toLowerCase() !== type.toLowerCase()) return false;
      if (q && !e.name.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
    return ok(items.slice(from, to + 1), {
      page,
      limit,
      total: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / limit)),
      source: "static",
    });
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("elections")
      .select("*, regions(id, name, region_type)", { count: "exact" })
      .order(field, { ascending })
      .range(from, to);

    if (year && Number.isFinite(Number(year))) query = query.eq("year", Number(year));
    if (type) query = query.eq("election_type", type);
    const orExpr = buildIlikeOr(["name", "description", "election_type"], q);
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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat pemilu.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const name = requireString(body, "name", 200);
  const election_type = requireString(body, "election_type", 64);
  const year = optionalNumber(body, "year");
  if (!name || !election_type || !year || year < 1900 || year > 2200) {
    return fail(400, "VALIDATION_ERROR", "Field 'name', 'election_type', dan 'year' (1900–2200) wajib valid.");
  }

  const region_id = optionalString(body, "region_id", 64) ?? null;
  if (region_id && !isUuid(region_id)) {
    return fail(400, "VALIDATION_ERROR", "Field 'region_id' harus berupa UUID valid.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("elections")
    .insert({
      name,
      election_type,
      year,
      region_id,
      start_date: optionalIsoDate(body, "start_date") ?? null,
      end_date: optionalIsoDate(body, "end_date") ?? null,
      description: optionalString(body, "description", 2000) ?? null,
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "elections",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

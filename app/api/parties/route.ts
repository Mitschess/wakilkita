import { createClient } from "@/lib/supabase/server";
import { isMockFallbackAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { mockParties } from "@/lib/data/parties";
import {
  buildIlikeOr,
  fail,
  handleSupabaseError,
  mockDisabledResponse,
  ok,
  optionalNumber,
  optionalString,
  optionalStringArray,
  parseJsonBody,
  parsePagination,
  parseSort,
  requireString,
  slugifyText,
  totalPagesFor,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS = ["dpr_seats_2024", "name", "founded_year", "created_at"] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "dpr_seats_2024", false);
  const q = (searchParams.get("q") ?? "").trim();
  const parliamentOnly = searchParams.get("parliament") === "true";

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const ql = q.toLowerCase();
    const filtered = mockParties.filter((p) => {
      if (parliamentOnly && p.dprSeats2024 <= 0) return false;
      if (
        ql &&
        !p.name.toLowerCase().includes(ql) &&
        !p.shortName.toLowerCase().includes(ql) &&
        !p.chairman.toLowerCase().includes(ql)
      ) {
        return false;
      }
      return true;
    });
    const total = filtered.length;
    return ok(filtered.slice(from, to + 1), {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      source: "static",
    });
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("parties")
      .select("*, party_track_records(*), party_election_results(*)", { count: "exact" })
      .order(field, { ascending, nullsFirst: false })
      .range(from, to);

    if (parliamentOnly) query = query.gt("dpr_seats_2024", 0);
    const orExpr = buildIlikeOr(["name", "short_name", "chairman"], q);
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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat partai.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const name = requireString(body, "name", 200);
  if (!name) return fail(400, "VALIDATION_ERROR", "Field 'name' wajib diisi.");

  const short_name = optionalString(body, "short_name", 100) ?? name;
  const payload = {
    name,
    short_name,
    slug: optionalString(body, "slug", 120) || slugifyText(short_name),
    color: optionalString(body, "color", 32) ?? null,
    secondary_color: optionalString(body, "secondary_color", 32) ?? null,
    logo_url: optionalString(body, "logo_url", 1000) ?? null,
    website_url: optionalString(body, "website_url", 500) ?? null,
    founded_year: optionalNumber(body, "founded_year") ?? null,
    chairman: optionalString(body, "chairman", 200) ?? null,
    ideology: optionalStringArray(body, "ideology") ?? [],
    spectrum: optionalString(body, "spectrum", 32) ?? null,
    description: optionalString(body, "description", 5000) ?? null,
    vision: optionalString(body, "vision", 2000) ?? null,
    mission: optionalStringArray(body, "mission") ?? [],
    key_programs: optionalStringArray(body, "key_programs") ?? [],
    focus_areas: optionalStringArray(body, "focus_areas") ?? [],
    head_office: optionalString(body, "head_office", 500) ?? null,
    dpr_seats_2024: optionalNumber(body, "dpr_seats_2024") ?? null,
    member_count: optionalString(body, "member_count", 100) ?? null,
  };

  const { data, error } = await auth.ctx.supabase
    .from("parties")
    .insert(payload)
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "parties",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

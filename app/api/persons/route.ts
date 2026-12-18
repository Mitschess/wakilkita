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
  optionalBoolean,
  optionalIsoDate,
  optionalString,
  optionalStringArray,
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

const ALLOWED_SORTS = ["full_name", "updated_at", "created_at", "profile_depth"] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "full_name", true);
  const q = (searchParams.get("q") ?? "").trim();
  const profileDepth = searchParams.get("profile_depth");
  const party = searchParams.get("party");
  const province = searchParams.get("province");
  const office = searchParams.get("office");
  const isPublished = parseBooleanParam(searchParams, "is_published");

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const ql = q.toLowerCase();
    const filtered = mockCandidates.filter((c) => {
      if (profileDepth && (c.profileDepth ?? "full") !== profileDepth) return false;
      if (party && c.party.shortName.toLowerCase() !== party.toLowerCase()) return false;
      if (province && c.constituency.province.toLowerCase() !== province.toLowerCase()) return false;
      if (office && c.currentOffice?.kind !== office) return false;
      if (
        ql &&
        !c.name.toLowerCase().includes(ql) &&
        !c.party.shortName.toLowerCase().includes(ql) &&
        !c.constituency.name.toLowerCase().includes(ql)
      ) {
        return false;
      }
      return true;
    });
    const total = filtered.length;
    const items = filtered.slice(from, to + 1);
    return ok(items, {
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
      .from("persons")
      .select(
        `
        id, full_name, slug, photo_url, biography, profile_depth, is_published, updated_at,
        education, occupation, organizations, public_positions,
        candidacies (
          id, candidacy_role, result_status, vote_count,
          parties (id, name, short_name, slug, color, logo_url),
          elections (id, name, election_type, year),
          constituencies (id, name, province_name, city_name)
        ),
        appointments (
          id, start_date, end_date, is_acting, appointment_status, details,
          positions (id, name, slug),
          organizations (id, name, slug)
        )
      `,
        { count: "exact" },
      )
      .order(field, { ascending })
      .range(from, to);

    if (q) {
      const orExpr = buildIlikeOr(["full_name", "slug", "biography"], q);
      if (orExpr) query = query.or(orExpr);
    }
    if (profileDepth === "full" || profileDepth === "directory") {
      query = query.eq("profile_depth", profileDepth);
    }
    if (isPublished !== undefined) {
      query = query.eq("is_published", isPublished);
    }
    if (party && isUuid(party)) {
      query = query.eq("candidacies.party_id", party);
    }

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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat persons.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const full_name = requireString(body, "full_name", 200);
  if (!full_name) return fail(400, "VALIDATION_ERROR", "Field 'full_name' wajib diisi.");

  const slug = optionalString(body, "slug", 200) || slugifyText(full_name);
  const profile_depth =
    body.profile_depth === "full" || body.profile_depth === "directory"
      ? body.profile_depth
      : "directory";

  const payload = {
    full_name,
    slug,
    photo_url: optionalString(body, "photo_url", 1000) ?? null,
    biography: optionalString(body, "biography", 5000) ?? null,
    birth_date: optionalIsoDate(body, "birth_date") ?? null,
    birth_place: optionalString(body, "birth_place", 200) ?? null,
    aliases: optionalStringArray(body, "aliases") ?? [],
    public_profile_url: optionalString(body, "public_profile_url", 1000) ?? null,
    profile_depth,
    is_published: optionalBoolean(body, "is_published") ?? false,
    education: optionalStringArray(body, "education") ?? [],
    occupation: optionalStringArray(body, "occupation") ?? [],
    organizations: optionalStringArray(body, "organizations") ?? [],
    public_positions: optionalStringArray(body, "public_positions") ?? [],
  };

  const { data, error } = await auth.ctx.supabase
    .from("persons")
    .insert(payload)
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "persons",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

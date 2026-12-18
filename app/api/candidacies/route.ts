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
  optionalNumber,
  optionalString,
  optionalStringArray,
  parseBooleanParam,
  parseJsonBody,
  parsePagination,
  parseSort,
  requireString,
  totalPagesFor,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS = ["created_at", "updated_at", "candidacy_role", "vote_count"] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "created_at", false);
  const personId = searchParams.get("person_id");
  const electionId = searchParams.get("election_id");
  const partyId = searchParams.get("party_id");
  const q = (searchParams.get("q") ?? "").trim();
  const isPublished = parseBooleanParam(searchParams, "is_published");

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const items = mockCandidates
      .filter((c) => !personId || c.id === personId || c.slug === personId)
      .filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()))
      .map((c) => ({
        id: `cand-${c.id}`,
        person_id: c.id,
        person_name: c.name,
        party: c.party,
        election: c.election,
        constituency: c.constituency,
        vision_mission: c.visionMission,
        programs: c.programs,
      }));
    return ok(items.slice(from, to + 1), {
      page,
      limit,
      total: items.length,
      totalPages: totalPagesFor(items.length, limit),
      source: "static",
    });
  }

  if (
    (personId && !isUuid(personId)) ||
    (electionId && !isUuid(electionId)) ||
    (partyId && !isUuid(partyId))
  ) {
    return fail(400, "VALIDATION_ERROR", "Parameter 'person_id' / 'election_id' / 'party_id' harus berupa UUID valid.");
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("candidacies")
      .select("*, persons(id, full_name, slug), parties(id, name, short_name, slug, color), elections(id, name, election_type, year), constituencies(id, name, province_name)", {
        count: "exact",
      })
      .order(field, { ascending })
      .range(from, to);

    if (personId) query = query.eq("person_id", personId);
    if (electionId) query = query.eq("election_id", electionId);
    if (partyId) query = query.eq("party_id", partyId);
    if (isPublished !== undefined) query = query.eq("is_published", isPublished);
    const orExpr = buildIlikeOr(["candidacy_role", "result_status", "vision_mission"], q);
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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat pencalonan.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const person_id = requireString(body, "person_id", 64);
  const election_id = requireString(body, "election_id", 64);
  const candidacy_role = requireString(body, "candidacy_role", 100);
  if (!person_id || !isUuid(person_id) || !election_id || !isUuid(election_id) || !candidacy_role) {
    return fail(400, "VALIDATION_ERROR", "Field 'person_id', 'election_id' (UUID), dan 'candidacy_role' wajib diisi.");
  }

  const party_id = optionalString(body, "party_id", 64) ?? null;
  const constituency_id = optionalString(body, "constituency_id", 64) ?? null;
  if ((party_id && !isUuid(party_id)) || (constituency_id && !isUuid(constituency_id))) {
    return fail(400, "VALIDATION_ERROR", "Field 'party_id' / 'constituency_id' harus berupa UUID valid.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("candidacies")
    .insert({
      person_id,
      election_id,
      party_id,
      constituency_id,
      candidate_number: optionalString(body, "candidate_number", 32) ?? null,
      candidacy_role,
      result_status: optionalString(body, "result_status", 64) ?? null,
      vote_count: optionalNumber(body, "vote_count") ?? null,
      vision_mission: optionalString(body, "vision_mission", 5000) ?? null,
      programs: optionalStringArray(body, "programs") ?? [],
      is_published: optionalBoolean(body, "is_published") ?? false,
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "candidacies",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

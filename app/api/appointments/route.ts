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
  parseBooleanParam,
  parseJsonBody,
  parsePagination,
  parseSort,
  requireString,
  totalPagesFor,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS = ["start_date", "updated_at", "created_at"] as const;
const STATUSES = ["active", "completed", "resigned", "dismissed", "replaced", "unknown"] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const { field, ascending } = parseSort(searchParams, ALLOWED_SORTS, "start_date", false);
  const personId = searchParams.get("person_id");
  const positionId = searchParams.get("position_id");
  const status = searchParams.get("status");
  const q = (searchParams.get("q") ?? "").trim();
  const isPublished = parseBooleanParam(searchParams, "is_published");

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const items = mockCandidates
      .filter((c) => c.currentOffice)
      .filter((c) => !personId || c.id === personId || c.slug === personId)
      .map((c) => ({
        id: `appt-${c.id}`,
        person_id: c.id,
        person_name: c.name,
        appointment_status: "active",
        ...c.currentOffice,
      }));
    const total = items.length;
    return ok(items.slice(from, to + 1), {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      source: "static",
    });
  }

  if ((personId && !isUuid(personId)) || (positionId && !isUuid(positionId))) {
    return fail(400, "VALIDATION_ERROR", "Parameter 'person_id' / 'position_id' harus berupa UUID valid.");
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("appointments")
      .select("*, persons(id, full_name, slug), positions(id, name, slug), organizations(id, name, slug), regions(id, name, region_type)", {
        count: "exact",
      })
      .order(field, { ascending, nullsFirst: false })
      .range(from, to);

    if (personId) query = query.eq("person_id", personId);
    if (positionId) query = query.eq("position_id", positionId);
    if (status && STATUSES.includes(status as (typeof STATUSES)[number])) {
      query = query.eq("appointment_status", status);
    }
    if (isPublished !== undefined) query = query.eq("is_published", isPublished);
    const orExpr = buildIlikeOr(["notes", "appointment_reference"], q);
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
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat jabatan pejabat.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const person_id = requireString(body, "person_id", 64);
  const position_id = requireString(body, "position_id", 64);
  const organization_id = requireString(body, "organization_id", 64);
  if (!person_id || !isUuid(person_id) || !position_id || !isUuid(position_id) || !organization_id || !isUuid(organization_id)) {
    return fail(400, "VALIDATION_ERROR", "Field 'person_id', 'position_id', dan 'organization_id' wajib UUID valid.");
  }

  const region_id = optionalString(body, "region_id", 64) ?? null;
  if (region_id && !isUuid(region_id)) {
    return fail(400, "VALIDATION_ERROR", "Field 'region_id' harus berupa UUID valid.");
  }

  const appointment_status =
    typeof body.appointment_status === "string" &&
    STATUSES.includes(body.appointment_status as (typeof STATUSES)[number])
      ? body.appointment_status
      : "active";

  const { data, error } = await auth.ctx.supabase
    .from("appointments")
    .insert({
      person_id,
      position_id,
      organization_id,
      region_id,
      start_date: optionalIsoDate(body, "start_date") ?? null,
      end_date: optionalIsoDate(body, "end_date") ?? null,
      is_acting: optionalBoolean(body, "is_acting") ?? false,
      appointment_status,
      appointment_reference: optionalString(body, "appointment_reference", 1000) ?? null,
      notes: optionalString(body, "notes", 2000) ?? null,
      is_published: optionalBoolean(body, "is_published") ?? false,
      details: body.details && typeof body.details === "object" ? body.details : {},
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "appointments",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

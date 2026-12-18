import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalIsoDate,
  optionalNumber,
  optionalString,
} from "@/lib/api/http";
import { handleDeleteById, handlePatchById } from "@/lib/api/crud";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  if (!isSupabaseConfigured()) return mockDisabledResponse();

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID pemilu harus berupa UUID valid.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("elections")
    .select(
      `*, regions(id, name, region_type),
       constituencies(id, name, province_name, city_name, constituency_code),
       candidacies(id, candidate_number, candidacy_role, result_status, vote_count, persons(id, full_name, slug), parties(id, name, short_name, slug, color))`,
    )
    .eq("id", id)
    .maybeSingle();

  if (error) return handleSupabaseError(error);
  if (!data) return fail(404, "NOT_FOUND", "Pemilu tidak ditemukan.");
  return ok(data, { source: "supabase" });
}

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return handlePatchById({
    req,
    id,
    table: "elections",
    notFoundMessage: "Pemilu tidak ditemukan.",
    buildPatch: (body) => {
      const patch: Record<string, unknown> = {};
      const name = optionalString(body, "name", 200);
      if (name !== undefined) {
        if (!name) return { ok: false, code: "VALIDATION_ERROR", message: "Field 'name' tidak boleh kosong." };
        patch.name = name;
      }
      const electionType = optionalString(body, "election_type", 64);
      if (electionType !== undefined) {
        if (!electionType) {
          return { ok: false, code: "VALIDATION_ERROR", message: "Field 'election_type' tidak boleh kosong." };
        }
        patch.election_type = electionType;
      }
      const year = optionalNumber(body, "year");
      if (year !== undefined) {
        if (year === null || year < 1900 || year > 2200) {
          return { ok: false, code: "VALIDATION_ERROR", message: "Field 'year' harus berada di rentang 1900–2200." };
        }
        patch.year = year;
      }
      const regionId = optionalString(body, "region_id", 64);
      if (regionId !== undefined) {
        if (regionId && !isUuid(regionId)) {
          return { ok: false, code: "VALIDATION_ERROR", message: "Field 'region_id' harus berupa UUID valid." };
        }
        patch.region_id = regionId;
      }
      const startDate = optionalIsoDate(body, "start_date");
      if (startDate !== undefined) patch.start_date = startDate;
      const endDate = optionalIsoDate(body, "end_date");
      if (endDate !== undefined) patch.end_date = endDate;
      const description = optionalString(body, "description", 2000);
      if (description !== undefined) patch.description = description;
      return { ok: true, patch };
    },
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return handleDeleteById({
    id,
    table: "elections",
    notFoundMessage: "Pemilu tidak ditemukan.",
  });
}

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalBoolean,
  optionalNumber,
  optionalString,
  optionalStringArray,
} from "@/lib/api/http";
import { handleDeleteById, handlePatchById } from "@/lib/api/crud";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  if (!isSupabaseConfigured()) return mockDisabledResponse();

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID pencalonan harus berupa UUID valid.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("candidacies")
    .select(
      "*, persons(id, full_name, slug, photo_url), parties(id, name, short_name, slug, color), elections(id, name, election_type, year), constituencies(id, name, province_name, city_name)",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) return handleSupabaseError(error);
  if (!data) return fail(404, "NOT_FOUND", "Data pencalonan tidak ditemukan.");
  return ok(data, { source: "supabase" });
}

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return handlePatchById({
    req,
    id,
    table: "candidacies",
    notFoundMessage: "Data pencalonan tidak ditemukan.",
    buildPatch: (body) => {
      const patch: Record<string, unknown> = {};
      for (const fk of ["person_id", "election_id", "party_id", "constituency_id"] as const) {
        const v = optionalString(body, fk, 64);
        if (v !== undefined) {
          if (v && !isUuid(v)) {
            return { ok: false, code: "VALIDATION_ERROR", message: `Field '${fk}' harus berupa UUID valid.` };
          }
          if ((fk === "person_id" || fk === "election_id") && !v) {
            return { ok: false, code: "VALIDATION_ERROR", message: `Field '${fk}' tidak boleh null.` };
          }
          patch[fk] = v;
        }
      }
      const role = optionalString(body, "candidacy_role", 100);
      if (role !== undefined) {
        if (!role) return { ok: false, code: "VALIDATION_ERROR", message: "Field 'candidacy_role' wajib diisi." };
        patch.candidacy_role = role;
      }
      for (const f of ["candidate_number", "result_status", "vision_mission"] as const) {
        const v = optionalString(body, f, f === "vision_mission" ? 5000 : 64);
        if (v !== undefined) patch[f] = v;
      }
      const voteCount = optionalNumber(body, "vote_count");
      if (voteCount !== undefined) {
        if (voteCount !== null && voteCount < 0) {
          return { ok: false, code: "VALIDATION_ERROR", message: "Field 'vote_count' tidak boleh negatif." };
        }
        patch.vote_count = voteCount;
      }
      const programs = optionalStringArray(body, "programs");
      if (programs !== undefined) patch.programs = programs;
      const isPublished = optionalBoolean(body, "is_published");
      if (isPublished !== undefined) patch.is_published = isPublished;
      return { ok: true, patch };
    },
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return handleDeleteById({
    id,
    table: "candidacies",
    notFoundMessage: "Data pencalonan tidak ditemukan.",
  });
}

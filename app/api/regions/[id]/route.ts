import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalString,
} from "@/lib/api/http";
import { handleDeleteById, handlePatchById } from "@/lib/api/crud";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const REGION_TYPES = ["country", "province", "regency", "city", "district", "village"] as const;

export async function GET(_req: Request, { params }: Params) {
  if (!isSupabaseConfigured()) return mockDisabledResponse();

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID wilayah harus berupa UUID valid.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("regions")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) return handleSupabaseError(error);
  if (!data) return fail(404, "NOT_FOUND", "Wilayah tidak ditemukan.");
  return ok(data, { source: "supabase" });
}

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return handlePatchById({
    req,
    id,
    table: "regions",
    notFoundMessage: "Wilayah tidak ditemukan.",
    buildPatch: (body) => {
      const patch: Record<string, unknown> = {};
      const name = optionalString(body, "name", 200);
      if (name !== undefined) {
        if (!name) return { ok: false, code: "VALIDATION_ERROR", message: "Field 'name' tidak boleh kosong." };
        patch.name = name;
      }
      const regionType = optionalString(body, "region_type", 32);
      if (regionType !== undefined) {
        if (!regionType || !REGION_TYPES.includes(regionType as (typeof REGION_TYPES)[number])) {
          return {
            ok: false,
            code: "VALIDATION_ERROR",
            message: `Field 'region_type' harus salah satu dari: ${REGION_TYPES.join(", ")}.`,
          };
        }
        patch.region_type = regionType;
      }
      const parentId = optionalString(body, "parent_id", 64);
      if (parentId !== undefined) {
        if (parentId && !isUuid(parentId)) {
          return { ok: false, code: "VALIDATION_ERROR", message: "Field 'parent_id' harus berupa UUID valid." };
        }
        if (parentId === id) {
          return { ok: false, code: "VALIDATION_ERROR", message: "Field 'parent_id' tidak boleh merujuk diri sendiri." };
        }
        patch.parent_id = parentId;
      }
      const officialCode = optionalString(body, "official_code", 64);
      if (officialCode !== undefined) patch.official_code = officialCode;
      return { ok: true, patch };
    },
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return handleDeleteById({
    id,
    table: "regions",
    notFoundMessage: "Wilayah tidak ditemukan.",
  });
}

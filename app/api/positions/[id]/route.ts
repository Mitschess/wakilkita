import { createClient } from "@/lib/supabase/server";
import { isMockFallbackAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { OFFICE_KIND_LABELS } from "@/lib/data/officials";
import {
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalBoolean,
  optionalString,
  slugifyText,
} from "@/lib/api/http";
import { handleDeleteById, handlePatchById } from "@/lib/api/crud";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;

  if (!isSupabaseConfigured()) {
    if (!isMockFallbackAllowed()) return mockDisabledResponse();
    const entry = Object.entries(OFFICE_KIND_LABELS).find(([slug]) => slug === id);
    if (!entry) return fail(404, "NOT_FOUND", "Jabatan tidak ditemukan.");
    return ok({ id: entry[0], slug: entry[0], name: entry[1], is_elected: true }, { source: "static" });
  }

  const supabase = await createClient();
  const matchCol = isUuid(id) ? "id" : "slug";
  const { data, error } = await supabase
    .from("positions")
    .select("*")
    .eq(matchCol, id)
    .maybeSingle();

  if (error) return handleSupabaseError(error);
  if (!data) return fail(404, "NOT_FOUND", "Jabatan tidak ditemukan.");
  return ok(data, { source: "supabase" });
}

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return handlePatchById({
    req,
    id,
    table: "positions",
    notFoundMessage: "Jabatan tidak ditemukan.",
    buildPatch: (body) => {
      const patch: Record<string, unknown> = {};
      const name = optionalString(body, "name", 200);
      if (name !== undefined) {
        if (!name) return { ok: false, code: "VALIDATION_ERROR", message: "Field 'name' tidak boleh kosong." };
        patch.name = name;
      }
      const slug = optionalString(body, "slug", 120);
      if (slug !== undefined) patch.slug = slug || (name ? slugifyText(name) : null);
      for (const f of ["position_level", "position_type", "description"] as const) {
        const v = optionalString(body, f, f === "description" ? 2000 : 64);
        if (v !== undefined) patch[f] = v;
      }
      const isElected = optionalBoolean(body, "is_elected");
      if (isElected !== undefined) patch.is_elected = isElected;
      return { ok: true, patch };
    },
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  return handleDeleteById({
    id,
    table: "positions",
    notFoundMessage: "Jabatan tidak ditemukan.",
  });
}

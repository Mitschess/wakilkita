import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalBoolean,
  optionalIsoDate,
  optionalString,
} from "@/lib/api/http";
import { handleDeleteById, handlePatchById } from "@/lib/api/crud";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const VERIF_STATUSES = [
  "verified",
  "partially_verified",
  "needs_review",
  "unverified",
  "rejected",
] as const;

export async function GET(_req: Request, { params }: Params) {
  if (!isSupabaseConfigured()) return mockDisabledResponse();

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID posisi isu harus berupa UUID valid.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("issue_stances")
    .select(
      "*, persons(id, full_name, slug, photo_url), issues(id, slug, title, category), issue_stance_sources(*, news_sources(*))",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) return handleSupabaseError(error);
  if (!data) return fail(404, "NOT_FOUND", "Posisi isu tidak ditemukan.");
  return ok(data, { source: "supabase" });
}

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  return handlePatchById({
    req,
    id,
    table: "issue_stances",
    notFoundMessage: "Posisi isu tidak ditemukan.",
    buildPatch: (body) => {
      const patch: Record<string, unknown> = {};
      for (const fk of ["person_id", "issue_id"] as const) {
        const v = optionalString(body, fk, 64);
        if (v !== undefined) {
          if (!v || !isUuid(v)) {
            return { ok: false, code: "VALIDATION_ERROR", message: `Field '${fk}' harus berupa UUID valid.` };
          }
          patch[fk] = v;
        }
      }
      const stance = optionalString(body, "stance", 300);
      if (stance !== undefined) {
        if (!stance) return { ok: false, code: "VALIDATION_ERROR", message: "Field 'stance' tidak boleh kosong." };
        patch.stance = stance;
      }
      const description = optionalString(body, "description", 3000);
      if (description !== undefined) patch.description = description;
      const statementDate = optionalIsoDate(body, "statement_date");
      if (statementDate !== undefined) patch.statement_date = statementDate;
      const verificationStatus = optionalString(body, "verification_status", 32);
      if (verificationStatus !== undefined) {
        if (
          !verificationStatus ||
          !VERIF_STATUSES.includes(verificationStatus as (typeof VERIF_STATUSES)[number])
        ) {
          return {
            ok: false,
            code: "VALIDATION_ERROR",
            message: `Field 'verification_status' harus salah satu dari: ${VERIF_STATUSES.join(", ")}.`,
          };
        }
        patch.verification_status = verificationStatus;
      }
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
    table: "issue_stances",
    notFoundMessage: "Posisi isu tidak ditemukan.",
  });
}

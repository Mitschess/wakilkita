import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  fail,
  handleSupabaseError,
  isUuid,
  mockDisabledResponse,
  ok,
  optionalIsoDate,
  optionalString,
  parseJsonBody,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; evidenceId: string }> };

const VERIF_STATUSES = [
  "verified",
  "partially_verified",
  "needs_review",
  "unverified",
  "rejected",
] as const;

export async function GET(_req: Request, { params }: Params) {
  if (!isSupabaseConfigured()) return mockDisabledResponse();

  const { id, evidenceId } = await params;
  if (!isUuid(id) || !isUuid(evidenceId)) {
    return fail(400, "INVALID_ID", "ID janji dan bukti harus berupa UUID valid.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("promise_evidences")
    .select("*, promise_evidence_sources(*, news_sources(*))")
    .eq("id", evidenceId)
    .eq("promise_id", id)
    .maybeSingle();

  if (error) return handleSupabaseError(error);
  if (!data) return fail(404, "NOT_FOUND", "Bukti realisasi janji tidak ditemukan.");
  return ok(data, { source: "supabase" });
}

export async function PATCH(req: Request, { params }: Params) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id, evidenceId } = await params;
  if (!isUuid(id) || !isUuid(evidenceId)) {
    return fail(400, "INVALID_ID", "ID janji dan bukti harus berupa UUID valid.");
  }

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const { data: existing, error: fetchErr } = await auth.ctx.supabase
    .from("promise_evidences")
    .select("*")
    .eq("id", evidenceId)
    .eq("promise_id", id)
    .maybeSingle();

  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Bukti realisasi janji tidak ditemukan.");

  const patch: Record<string, unknown> = {};
  const title = optionalString(body, "title", 300);
  if (title !== undefined) {
    if (!title) return fail(400, "VALIDATION_ERROR", "Field 'title' tidak boleh kosong.");
    patch.title = title;
  }
  const description = optionalString(body, "description", 3000);
  if (description !== undefined) patch.description = description;
  const evidenceDate = optionalIsoDate(body, "evidence_date");
  if (evidenceDate !== undefined) patch.evidence_date = evidenceDate;
  const verificationStatus = optionalString(body, "verification_status", 32);
  if (verificationStatus !== undefined) {
    if (
      !verificationStatus ||
      !VERIF_STATUSES.includes(verificationStatus as (typeof VERIF_STATUSES)[number])
    ) {
      return fail(
        400,
        "VALIDATION_ERROR",
        `Field 'verification_status' harus salah satu dari: ${VERIF_STATUSES.join(", ")}.`,
      );
    }
    patch.verification_status = verificationStatus;
  }

  const sourceUrl = optionalString(body, "source_url", 1000);
  if (Object.keys(patch).length === 0 && sourceUrl === undefined) {
    return fail(400, "EMPTY_PATCH", "Tidak ada field valid untuk diperbarui.");
  }

  let updated = existing;
  if (Object.keys(patch).length > 0) {
    const { data, error } = await auth.ctx.supabase
      .from("promise_evidences")
      .update(patch)
      .eq("id", evidenceId)
      .eq("promise_id", id)
      .select("*")
      .single();
    if (error) return handleSupabaseError(error);
    updated = data;
  }

  if (sourceUrl) {
    const { error: srcErr } = await auth.ctx.supabase.from("promise_evidence_sources").insert({
      promise_evidence_id: evidenceId,
      source_url: sourceUrl,
      source_title: optionalString(body, "source_title", 300) ?? String(updated.title),
      evidence_excerpt: optionalString(body, "evidence_excerpt", 2000) ?? null,
    });
    if (srcErr) return handleSupabaseError(srcErr);
  }

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "update",
    tableName: "promise_evidences",
    recordId: evidenceId,
    oldData: existing,
    newData: { ...updated, ...(sourceUrl ? { source_url_added: sourceUrl } : {}) },
  });

  return ok(updated, { source: "supabase" });
}

export async function DELETE(_req: Request, { params }: Params) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id, evidenceId } = await params;
  if (!isUuid(id) || !isUuid(evidenceId)) {
    return fail(400, "INVALID_ID", "ID janji dan bukti harus berupa UUID valid.");
  }

  const { data: existing, error: fetchErr } = await auth.ctx.supabase
    .from("promise_evidences")
    .select("*")
    .eq("id", evidenceId)
    .eq("promise_id", id)
    .maybeSingle();

  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!existing) return fail(404, "NOT_FOUND", "Bukti realisasi janji tidak ditemukan.");

  const { error } = await auth.ctx.supabase
    .from("promise_evidences")
    .delete()
    .eq("id", evidenceId)
    .eq("promise_id", id);
  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "delete",
    tableName: "promise_evidences",
    recordId: evidenceId,
    oldData: existing,
  });

  return ok({ deleted: true, id: evidenceId }, { source: "supabase" });
}

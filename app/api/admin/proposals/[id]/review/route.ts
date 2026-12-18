import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";
import { fail, handleSupabaseError, isUuid, ok, parseJsonBody } from "@/lib/api/http";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const DECISIONS = ["approved", "rejected", "needs_more_evidence", "request_revision"] as const;

export async function POST(req: Request, { params }: Params) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID proposal harus berupa UUID valid.");

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const decision = typeof body.decision === "string" ? body.decision : "";
  if (!DECISIONS.includes(decision as (typeof DECISIONS)[number])) {
    return fail(400, "VALIDATION_ERROR", `Field 'decision' harus salah satu dari: ${DECISIONS.join(", ")}.`);
  }

  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  if (decision === "rejected" && !notes) {
    return fail(400, "VALIDATION_ERROR", "Alasan penolakan wajib diisi saat menolak usulan.");
  }

  const admin = createAdminClient();
  const { data: proposal, error: fetchErr } = await admin
    .from("proposed_updates")
    .select(
      `*, proposed_update_sources (
        id, evidence_excerpt,
        news_articles (id, title, url, published_at, news_source_id)
      )`,
    )
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) return handleSupabaseError(fetchErr);
  if (!proposal) return fail(404, "NOT_FOUND", "Usulan perubahan tidak ditemukan.");

  if (proposal.status === "applied") {
    return fail(409, "ALREADY_APPLIED", "Usulan ini sudah diterapkan ke data utama.");
  }

  // Catat review keputusan
  await admin.from("verification_reviews").insert({
    proposed_update_id: id,
    reviewer_id: auth.ctx.userId,
    decision,
    notes: notes || null,
  });

  const nowIso = new Date().toISOString();

  if (decision === "rejected") {
    const { data: updated, error: updErr } = await admin
      .from("proposed_updates")
      .update({
        status: "rejected",
        reviewed_at: nowIso,
        reviewed_by: auth.ctx.userId,
        rejection_reason: notes,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (updErr) return handleSupabaseError(updErr);

    await writeAuditLog({
      actorId: auth.ctx.userId,
      action: "reject_proposal",
      tableName: "proposed_updates",
      recordId: id,
      oldData: proposal,
      newData: updated,
    });
    return ok(updated);
  }

  if (decision === "needs_more_evidence" || decision === "request_revision") {
    const { data: updated, error: updErr } = await admin
      .from("proposed_updates")
      .update({
        status: "under_review",
        reviewed_at: nowIso,
        reviewed_by: auth.ctx.userId,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (updErr) return handleSupabaseError(updErr);
    return ok(updated);
  }

  // decision === "approved": gabungkan edited_data bila ada, lalu terapkan ke target_table
  const mergedData: Record<string, unknown> = {
    ...((proposal.proposed_data as Record<string, unknown>) ?? {}),
    ...(body.edited_data && typeof body.edited_data === "object"
      ? (body.edited_data as Record<string, unknown>)
      : {}),
  };

  let appliedTargetId: string | null = proposal.target_id ?? null;
  let oldSnapshot: unknown = null;
  const autoApply = body.auto_apply !== false;

  if (autoApply) {
    if (!proposal.person_id) {
      return fail(400, "MISSING_PERSON", "Usulan belum tertaut ke person_id yang valid.");
    }

    if (proposal.target_table === "track_records") {
      if (proposal.operation === "update" && proposal.target_id) {
        const { data: before } = await admin
          .from("track_records")
          .select("*")
          .eq("id", proposal.target_id)
          .maybeSingle();
        oldSnapshot = before;

        const { data: tr, error: trErr } = await admin
          .from("track_records")
          .update({
            title: String(mergedData.title ?? before?.title ?? "Pembaruan rekam jejak"),
            description: String(mergedData.description ?? before?.description ?? ""),
            category: String(mergedData.category ?? before?.category ?? "other"),
            verification_status: "verified",
            verification_note: notes || null,
            verified_at: nowIso,
            is_published: true,
          })
          .eq("id", proposal.target_id)
          .select("id")
          .single();
        if (trErr) return handleSupabaseError(trErr);
        appliedTargetId = tr.id;
      } else {
        const { data: tr, error: trErr } = await admin
          .from("track_records")
          .insert({
            person_id: proposal.person_id,
            title: String(mergedData.title ?? "Catatan rekam jejak"),
            description: String(mergedData.description ?? ""),
            category: String(mergedData.category ?? "public_statement"),
            entry_kind: mergedData.entry_kind === "timeline" ? "timeline" : "claim",
            factual_status: String(mergedData.factual_status ?? "confirmed"),
            verification_status: "verified",
            period_start:
              typeof mergedData.period_start === "string" && /^\d{4}-\d{2}-\d{2}/.test(mergedData.period_start)
                ? mergedData.period_start.slice(0, 10)
                : null,
            verification_note: notes || "Disetujui melalui Verification Queue",
            verified_at: nowIso,
            is_published: true,
          })
          .select("id")
          .single();
        if (trErr) return handleSupabaseError(trErr);
        appliedTargetId = tr.id;

        // Tautkan artikel sumber ke track_record_sources
        const sources = Array.isArray(proposal.proposed_update_sources)
          ? proposal.proposed_update_sources
          : [];
        for (const s of sources) {
          const art = (s as {
            evidence_excerpt?: string | null;
            news_articles?: {
              id: string;
              title: string;
              url: string;
              published_at: string | null;
              news_source_id: string | null;
            } | null;
          }).news_articles;
          if (!art) continue;
          await admin.from("track_record_sources").upsert(
            {
              track_record_id: appliedTargetId,
              news_article_id: art.id,
              news_source_id: art.news_source_id,
              source_url: art.url,
              source_title: art.title,
              published_at: art.published_at,
              evidence_excerpt: (s as { evidence_excerpt?: string | null }).evidence_excerpt ?? null,
            },
            { onConflict: "track_record_id,source_url" },
          );
        }
      }
    } else if (proposal.target_table === "appointments") {
      let targetApptId = proposal.target_id;
      if (!targetApptId) {
        const { data: activeAppt } = await admin
          .from("appointments")
          .select("*")
          .eq("person_id", proposal.person_id)
          .eq("appointment_status", "active")
          .maybeSingle();
        oldSnapshot = activeAppt;
        targetApptId = activeAppt?.id ?? null;
      }

      if (targetApptId) {
        const { data: updatedAppt, error: apptErr } = await admin
          .from("appointments")
          .update({
            appointment_status: String(mergedData.appointment_status ?? "completed"),
            end_date:
              typeof mergedData.end_date === "string" ? mergedData.end_date.slice(0, 10) : nowIso.slice(0, 10),
            notes: typeof mergedData.notes === "string" ? mergedData.notes : notes || null,
          })
          .eq("id", targetApptId)
          .select("id")
          .single();
        if (apptErr) return handleSupabaseError(apptErr);
        appliedTargetId = updatedAppt.id;
      }
    }
  }

  const { data: appliedRow, error: finalErr } = await admin
    .from("proposed_updates")
    .update({
      status: autoApply ? "applied" : "approved",
      proposed_data: mergedData,
      target_id: appliedTargetId,
      reviewed_at: nowIso,
      reviewed_by: auth.ctx.userId,
      ...(autoApply ? { applied_at: nowIso, applied_by: auth.ctx.userId } : {}),
    })
    .eq("id", id)
    .select("*")
    .single();

  if (finalErr) return handleSupabaseError(finalErr);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: autoApply ? "apply_proposal" : "approve_proposal",
    tableName: proposal.target_table,
    recordId: appliedTargetId,
    oldData: oldSnapshot,
    newData: mergedData,
  });

  return ok(appliedRow);
}

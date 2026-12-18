import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/api/auth";
import { fail, handleSupabaseError, isUuid, ok, parsePagination } from "@/lib/api/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 20, 100);
  const status = searchParams.get("status") ?? "pending";
  const updateType = searchParams.get("update_type");
  const minConfidence = Number(searchParams.get("min_confidence") ?? "0");

  try {
    const admin = createAdminClient();
    let query = admin
      .from("proposed_updates")
      .select(
        `
        *,
        persons (id, full_name, slug, photo_url),
        extraction_runs (id, model_name, prompt_version, processed_at),
        proposed_update_sources (
          id, evidence_excerpt, relevance,
          news_articles (id, title, url, published_at, news_sources(name, publisher))
        ),
        verification_reviews (id, decision, notes, reviewed_at, reviewer_id)
      `,
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(from, to);

    if (status && status !== "all") {
      query = query.eq("status", status);
    }
    if (updateType) {
      query = query.eq("update_type", updateType);
    }
    if (Number.isFinite(minConfidence) && minConfidence > 0) {
      query = query.gte("confidence", minConfidence);
    }

    const { data, error, count } = await query;
    if (error) return handleSupabaseError(error);

    // Sertakan snapshot data lama (`current_data`) untuk diff sebelum/sesudah
    const rows = data ?? [];
    const enriched = await Promise.all(
      rows.map(async (row) => {
        let currentData: Record<string, unknown> | null = null;
        if (row.target_id && isUuid(row.target_id)) {
          const { data: snap } = await admin
            .from(row.target_table)
            .select("*")
            .eq("id", row.target_id)
            .maybeSingle();
          currentData = (snap as Record<string, unknown> | null) ?? null;
        } else if (row.target_table === "appointments" && row.person_id) {
          const { data: snap } = await admin
            .from("appointments")
            .select("id, appointment_status, start_date, end_date, notes, details")
            .eq("person_id", row.person_id)
            .eq("appointment_status", "active")
            .maybeSingle();
          currentData = (snap as Record<string, unknown> | null) ?? null;
        }
        return { ...row, current_data: currentData };
      }),
    );

    const total = count ?? enriched.length;
    return ok(enriched, {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (e) {
    return fail(500, "PROPOSALS_LOAD_FAILED", e instanceof Error ? e.message : "Gagal memuat antrean verifikasi.");
  }
}

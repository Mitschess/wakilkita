import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/api/auth";
import { fail, ok } from "@/lib/api/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  try {
    const admin = createAdminClient();

    const [
      personsTotal,
      personsFull,
      partiesTotal,
      appointmentsTotal,
      trackTotal,
      trackPublished,
      promisesTotal,
      promisesRows,
      issuesTotal,
      sourcesTotal,
      feedsTotal,
      articlesTotal,
      proposalsPending,
      reportsPending,
      literacyTotal,
      glossaryTotal,
      auditTotal,
      recentAudit,
    ] = await Promise.all([
      admin.from("persons").select("id", { count: "exact", head: true }),
      admin.from("persons").select("id", { count: "exact", head: true }).eq("profile_depth", "full"),
      admin.from("parties").select("id", { count: "exact", head: true }),
      admin.from("appointments").select("id", { count: "exact", head: true }),
      admin.from("track_records").select("id", { count: "exact", head: true }),
      admin.from("track_records").select("id", { count: "exact", head: true }).eq("is_published", true),
      admin.from("promises").select("id", { count: "exact", head: true }),
      admin.from("promises").select("status"),
      admin.from("issues").select("id", { count: "exact", head: true }),
      admin.from("news_sources").select("id", { count: "exact", head: true }),
      admin.from("source_feeds").select("id", { count: "exact", head: true }),
      admin.from("news_articles").select("id", { count: "exact", head: true }),
      admin.from("proposed_updates").select("id", { count: "exact", head: true }).eq("status", "pending"),
      admin.from("reports").select("id", { count: "exact", head: true }).eq("status", "pending"),
      admin.from("literacy_articles").select("id", { count: "exact", head: true }),
      admin.from("glossary_terms").select("id", { count: "exact", head: true }),
      admin.from("audit_logs").select("id", { count: "exact", head: true }),
      admin
        .from("audit_logs")
        .select("id, actor_id, action, table_name, record_id, created_at")
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

    const promiseByStatus: Record<string, number> = {};
    for (const r of promisesRows.data ?? []) {
      const st = String(r.status);
      promiseByStatus[st] = (promiseByStatus[st] ?? 0) + 1;
    }

    return ok({
      counts: {
        persons: personsTotal.count ?? 0,
        personsFull: personsFull.count ?? 0,
        personsDirectory: Math.max(0, (personsTotal.count ?? 0) - (personsFull.count ?? 0)),
        parties: partiesTotal.count ?? 0,
        appointments: appointmentsTotal.count ?? 0,
        trackRecords: trackTotal.count ?? 0,
        trackRecordsPublished: trackPublished.count ?? 0,
        promises: promisesTotal.count ?? 0,
        issues: issuesTotal.count ?? 0,
        newsSources: sourcesTotal.count ?? 0,
        sourceFeeds: feedsTotal.count ?? 0,
        newsArticles: articlesTotal.count ?? 0,
        pendingProposals: proposalsPending.count ?? 0,
        pendingReports: reportsPending.count ?? 0,
        literacyArticles: literacyTotal.count ?? 0,
        glossaryTerms: glossaryTotal.count ?? 0,
        auditLogs: auditTotal.count ?? 0,
      },
      promiseByStatus,
      recentAudit: recentAudit.data ?? [],
    });
  } catch (e) {
    return fail(500, "STATS_ERROR", e instanceof Error ? e.message : "Gagal memuat statistik admin.");
  }
}

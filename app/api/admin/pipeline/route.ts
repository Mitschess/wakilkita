import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";
import { fail, isUuid, ok, parseJsonBody } from "@/lib/api/http";
import { ensureDefaultPipelineFeeds } from "@/lib/pipeline/sources";
import { runNewsSync } from "@/lib/pipeline/orchestrator";
import { processArticleExtraction } from "@/lib/pipeline/extractor";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  try {
    const admin = createAdminClient();
    const [feedsRes, runsRes, articlesRes, mentionsCountRes, extractionsCountRes] = await Promise.all([
      admin
        .from("source_feeds")
        .select("*, news_sources(id, name, publisher, source_type, base_url)")
        .order("last_fetched_at", { ascending: false, nullsFirst: false }),
      admin
        .from("fetch_runs")
        .select("*, source_feeds(feed_url, news_sources(name))")
        .order("started_at", { ascending: false })
        .limit(20),
      admin
        .from("news_articles")
        .select(
          "id, title, url, published_at, fetched_at, processing_status, news_sources(name), article_mentions(id, mentioned_name, match_confidence, person_id, persons(full_name))",
        )
        .order("fetched_at", { ascending: false })
        .limit(30),
      admin.from("article_mentions").select("id", { count: "exact", head: true }),
      admin.from("extraction_runs").select("id", { count: "exact", head: true }),
    ]);

    return ok({
      feeds: feedsRes.data ?? [],
      fetchRuns: runsRes.data ?? [],
      articles: articlesRes.data ?? [],
      counts: {
        feeds: feedsRes.data?.length ?? 0,
        articles: articlesRes.data?.length ?? 0,
        mentions: mentionsCountRes.count ?? 0,
        extractions: extractionsCountRes.count ?? 0,
      },
    });
  } catch (e) {
    return fail(500, "PIPELINE_LOAD_FAILED", e instanceof Error ? e.message : "Gagal memuat status pipeline.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const action = typeof body.action === "string" ? body.action : "sync_all";
  const admin = createAdminClient();

  try {
    if (action === "seed_default_feeds") {
      const res = await ensureDefaultPipelineFeeds(admin);
      await writeAuditLog({
        actorId: auth.ctx.userId,
        action: "seed_default_feeds",
        tableName: "source_feeds",
        newData: res,
      });
      return ok(res);
    }

    if (action === "extract_article") {
      const articleId = typeof body.article_id === "string" ? body.article_id : "";
      if (!isUuid(articleId)) {
        return fail(400, "VALIDATION_ERROR", "Field 'article_id' harus berupa UUID valid.");
      }
      const res = await processArticleExtraction(admin, articleId);
      await writeAuditLog({
        actorId: auth.ctx.userId,
        action: "extract_article",
        tableName: "extraction_runs",
        recordId: articleId,
        newData: res,
      });
      return ok(res);
    }

    if (action === "fetch_feed") {
      const feedId = typeof body.feed_id === "string" ? body.feed_id : "";
      if (!isUuid(feedId)) {
        return fail(400, "VALIDATION_ERROR", "Field 'feed_id' harus berupa UUID valid.");
      }
      const summary = await runNewsSync({ feedId });
      await writeAuditLog({
        actorId: auth.ctx.userId,
        action: "fetch_feed",
        tableName: "fetch_runs",
        recordId: feedId,
        newData: summary,
      });
      return ok(summary);
    }

    const summary = await runNewsSync();
    await writeAuditLog({
      actorId: auth.ctx.userId,
      action: "news_sync",
      tableName: "fetch_runs",
      newData: summary,
    });
    return ok(summary);
  } catch (e) {
    return fail(500, "PIPELINE_ACTION_FAILED", e instanceof Error ? e.message : "Aksi pipeline gagal.");
  }
}

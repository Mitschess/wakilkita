import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureDefaultPipelineFeeds } from "./sources";
import { runFetchForFeed } from "./fetcher";
import {
  type PartyLookup,
  type PersonLookup,
  type PipelineLookups,
  type PositionLookup,
  processArticleExtraction,
} from "./extractor";

export interface SyncSummary {
  sourcesEnsured: number;
  feedsCreated: number;
  feedsProcessed: number;
  articlesFound: number;
  articlesInserted: number;
  articlesExtracted: number;
  mentionsFound: number;
  proposalsCreated: number;
  feedResults: {
    feedId: string;
    feedUrl: string;
    sourceName: string;
    status: string;
    found: number;
    inserted: number;
    errorMessage: string | null;
  }[];
}

export async function runNewsSync(options?: {
  feedId?: string;
  maxExtractions?: number;
}): Promise<SyncSummary> {
  const admin = createAdminClient();
  const { sourcesEnsured, feedsCreated } = await ensureDefaultPipelineFeeds(admin);

  let feedQuery = admin
    .from("source_feeds")
    .select("id, news_source_id, feed_url, feed_type, is_active, news_sources(name, base_url)")
    .eq("is_active", true);

  if (options?.feedId) {
    feedQuery = feedQuery.eq("id", options.feedId);
  }

  const { data: feeds } = await feedQuery;
  const feedResults: SyncSummary["feedResults"] = [];
  let articlesFound = 0;
  let articlesInserted = 0;

  for (const f of feeds ?? []) {
    const ns = (f.news_sources as unknown as { name?: string; base_url?: string | null } | null) ?? null;
    const res = await runFetchForFeed(admin, {
      id: f.id,
      news_source_id: f.news_source_id,
      feed_url: f.feed_url,
      feed_type: f.feed_type,
      news_sources: ns,
    });
    articlesFound += res.found;
    articlesInserted += res.inserted;
    feedResults.push({
      feedId: f.id,
      feedUrl: f.feed_url,
      sourceName: ns?.name ?? "Sumber",
      status: res.status,
      found: res.found,
      inserted: res.inserted,
      errorMessage: res.errorMessage,
    });
  }

  const limit = options?.maxExtractions ?? 15;
  const { data: pendingArticles } = await admin
    .from("news_articles")
    .select("id")
    .in("processing_status", ["fetched", "pending"])
    .order("fetched_at", { ascending: false })
    .limit(limit);

  let articlesExtracted = 0;
  let mentionsFound = 0;
  let proposalsCreated = 0;

  if ((pendingArticles ?? []).length > 0) {
    const [{ data: personRows }, { data: partyRows }, { data: positionRows }] = await Promise.all([
      admin.from("persons").select("id, full_name, slug, aliases").eq("is_published", true).limit(2000),
      admin.from("parties").select("id, name, short_name, slug").limit(100),
      admin.from("positions").select("id, name, slug").limit(200),
    ]);

    const cachedLookups: PipelineLookups = {
      persons: (personRows ?? []) as PersonLookup[],
      parties: (partyRows ?? []) as PartyLookup[],
      positions: (positionRows ?? []) as PositionLookup[],
    };

    for (const art of pendingArticles ?? []) {
      try {
        const ext = await processArticleExtraction(admin, art.id, cachedLookups);
        articlesExtracted += 1;
        mentionsFound += ext.mentionsFound;
        proposalsCreated += ext.proposalsCreated;
      } catch {
        await admin
          .from("news_articles")
          .update({ processing_status: "failed" })
          .eq("id", art.id);
      }
    }
  }

  return {
    sourcesEnsured,
    feedsCreated,
    feedsProcessed: feedResults.length,
    articlesFound,
    articlesInserted,
    articlesExtracted,
    mentionsFound,
    proposalsCreated,
    feedResults,
  };
}

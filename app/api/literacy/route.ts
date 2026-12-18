import { fetchAllArticles, fetchAllGlossary } from "@/lib/db/repository";
import {
  fail,
  handleSupabaseError,
  ok,
  optionalBoolean,
  optionalIsoDate,
  optionalNumber,
  optionalString,
  optionalStringArray,
  parseJsonBody,
  parsePagination,
  requireString,
  slugifyText,
  totalPagesFor,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const { page, limit, from, to } = parsePagination(searchParams, 50, 100);
    const type = searchParams.get("type");
    const category = searchParams.get("category");
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();

    const [articlesRes, glossaryRes] = await Promise.all([
      type === "glossary" ? Promise.resolve(null) : fetchAllArticles(),
      type === "articles" ? Promise.resolve(null) : fetchAllGlossary(),
    ]);

    const filteredArticles = (articlesRes?.articles ?? []).filter((a) => {
      if (category && a.category.toLowerCase() !== category.toLowerCase()) return false;
      if (q && !a.title.toLowerCase().includes(q) && !a.excerpt.toLowerCase().includes(q)) return false;
      return true;
    });

    const filteredGlossary = (glossaryRes?.glossary ?? []).filter((g) => {
      if (q && !g.term.toLowerCase().includes(q) && !g.definition.toLowerCase().includes(q)) return false;
      return true;
    });

    const articles = filteredArticles.slice(from, to + 1);
    const glossary = filteredGlossary.slice(from, to + 1);
    const total =
      type === "glossary"
        ? filteredGlossary.length
        : type === "articles"
          ? filteredArticles.length
          : filteredArticles.length + filteredGlossary.length;

    const source = articlesRes?.source ?? glossaryRes?.source ?? "supabase";
    return ok(
      { articles, glossary },
      {
        page,
        limit,
        total,
        totalPages: totalPagesFor(total, limit),
        source,
      },
    );
  } catch (e) {
    return fail(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Gagal memuat konten literasi.");
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  if (body.kind === "glossary") {
    const term = requireString(body, "term", 200);
    const definition = requireString(body, "definition", 3000);
    if (!term || !definition) {
      return fail(400, "VALIDATION_ERROR", "Field 'term' dan 'definition' wajib diisi.");
    }

    const { data, error } = await auth.ctx.supabase
      .from("glossary_terms")
      .insert({
        term,
        slug: optionalString(body, "slug", 200) || slugifyText(term),
        definition,
        related_terms: optionalStringArray(body, "related_terms") ?? [],
        is_published: optionalBoolean(body, "is_published") ?? true,
      })
      .select("*")
      .single();

    if (error) return handleSupabaseError(error);

    await writeAuditLog({
      actorId: auth.ctx.userId,
      action: "create",
      tableName: "glossary_terms",
      recordId: data.id,
      newData: data,
    });
    return ok(data, { source: "supabase" }, 201);
  }

  const title = requireString(body, "title", 300);
  const content = requireString(body, "content", 50000);
  if (!title || !content) {
    return fail(400, "VALIDATION_ERROR", "Field 'title' dan 'content' wajib diisi.");
  }

  const { data, error } = await auth.ctx.supabase
    .from("literacy_articles")
    .insert({
      title,
      slug: optionalString(body, "slug", 220) || slugifyText(title),
      excerpt: optionalString(body, "excerpt", 1000) ?? null,
      content,
      category: optionalString(body, "category", 120) ?? "Umum",
      author_id: auth.ctx.userId,
      author_name: optionalString(body, "author_name", 200) ?? "Tim Redaksi WakilKita",
      read_time_minutes: optionalNumber(body, "read_time_minutes") ?? 5,
      tags: optionalStringArray(body, "tags") ?? [],
      is_published: optionalBoolean(body, "is_published") ?? false,
      published_at: optionalIsoDate(body, "published_at") ?? new Date().toISOString(),
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "literacy_articles",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

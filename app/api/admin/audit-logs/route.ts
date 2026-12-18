import { requireAdmin } from "@/lib/api/auth";
import { handleSupabaseError, ok, parsePagination, totalPagesFor } from "@/lib/api/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const { page, limit, from, to } = parsePagination(searchParams, 30, 100);
  const tableName = searchParams.get("table_name");
  const action = searchParams.get("action");

  let query = auth.ctx.supabase
    .from("audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (tableName) query = query.eq("table_name", tableName);
  if (action) query = query.eq("action", action);

  const { data, error, count } = await query;
  if (error) return handleSupabaseError(error);

  const total = count ?? data?.length ?? 0;
  return ok(data ?? [], {
    page,
    limit,
    total,
    totalPages: totalPagesFor(total, limit),
  });
}

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";
import { fail, ok } from "@/lib/api/http";
import { runNewsSync } from "@/lib/pipeline/orchestrator";

export const dynamic = "force-dynamic";

function hasValidCronSecret(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const authHeader = req.headers.get("authorization") ?? "";
  return authHeader === `Bearer ${secret}`;
}

export async function GET(req: Request) {
  if (!isSupabaseConfigured()) {
    return fail(503, "SUPABASE_NOT_CONFIGURED", "Supabase belum dikonfigurasi.");
  }

  // Izinkan Vercel Cron (Authorization: Bearer CRON_SECRET) atau staf yang login
  let actorId: string | null = null;
  if (!hasValidCronSecret(req)) {
    const auth = await requireStaff();
    if (!auth.ok) return auth.response;
    actorId = auth.ctx.userId;
  }

  try {
    const summary = await runNewsSync();
    if (actorId) {
      await writeAuditLog({
        actorId,
        action: "news_sync",
        tableName: "fetch_runs",
        newData: summary,
      });
    }
    return ok(summary);
  } catch (e) {
    return fail(500, "SYNC_FAILED", e instanceof Error ? e.message : "Sinkronisasi berita gagal.");
  }
}

export async function POST(req: Request) {
  return GET(req);
}

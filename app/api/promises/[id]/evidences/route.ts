import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  fail,
  handleSupabaseError,
  isUuid,
  ok,
  optionalIsoDate,
  optionalString,
  parseJsonBody,
  requireString,
} from "@/lib/api/http";
import { requireStaff, writeAuditLog } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  if (!isSupabaseConfigured()) {
    return fail(503, "SUPABASE_NOT_CONFIGURED", "Supabase belum dikonfigurasi di .env.local.");
  }

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID janji harus berupa UUID valid.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("promise_evidences")
    .select("*, promise_evidence_sources(*, news_sources(*))")
    .eq("promise_id", id)
    .order("evidence_date", { ascending: false, nullsFirst: false });

  if (error) return handleSupabaseError(error);
  return ok(data ?? [], { source: "supabase" });
}

export async function POST(req: Request, { params }: Params) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID janji harus berupa UUID valid.");

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const title = requireString(body, "title", 300);
  if (!title) return fail(400, "VALIDATION_ERROR", "Field 'title' wajib diisi.");

  const { data, error } = await auth.ctx.supabase
    .from("promise_evidences")
    .insert({
      promise_id: id,
      title,
      description: optionalString(body, "description", 3000) ?? null,
      evidence_date: optionalIsoDate(body, "evidence_date") ?? null,
      verification_status: optionalString(body, "verification_status", 32) ?? "unverified",
    })
    .select("*")
    .single();

  if (error) return handleSupabaseError(error);

  const sourceUrl = optionalString(body, "source_url", 1000);
  if (sourceUrl) {
    await auth.ctx.supabase.from("promise_evidence_sources").insert({
      promise_evidence_id: data.id,
      source_url: sourceUrl,
      source_title: optionalString(body, "source_title", 300) ?? title,
      evidence_excerpt: optionalString(body, "evidence_excerpt", 2000) ?? null,
    });
  }

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: "create",
    tableName: "promise_evidences",
    recordId: data.id,
    newData: data,
  });

  return ok(data, { source: "supabase" }, 201);
}

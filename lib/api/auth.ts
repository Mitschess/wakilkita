import "server-only";
import type { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { fail } from "./http";

export type AppRole = "user" | "verifier" | "admin";

export interface AuthContext {
  userId: string;
  email: string | null;
  roles: AppRole[];
  isAdmin: boolean;
  isStaff: boolean;
  supabase: Awaited<ReturnType<typeof createClient>>;
}

export async function getAuthContext(): Promise<
  { ok: true; ctx: AuthContext } | { ok: false; response: NextResponse }
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: fail(
        503,
        "SUPABASE_NOT_CONFIGURED",
        "Supabase belum dikonfigurasi di .env.local.",
      ),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      response: fail(401, "UNAUTHORIZED", "Silakan login terlebih dahulu."),
    };
  }

  const { data: roleRows, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  if (roleError) {
    return {
      ok: false,
      response: fail(500, "ROLE_CHECK_FAILED", "Gagal memeriksa role pengguna."),
    };
  }

  const roles = (roleRows ?? []).map((r) => r.role as AppRole);
  const isAdmin = roles.includes("admin");
  const isStaff = isAdmin || roles.includes("verifier");

  return {
    ok: true,
    ctx: {
      userId: user.id,
      email: user.email ?? null,
      roles,
      isAdmin,
      isStaff,
      supabase,
    },
  };
}

export async function requireStaff(): Promise<
  { ok: true; ctx: AuthContext } | { ok: false; response: NextResponse }
> {
  const res = await getAuthContext();
  if (!res.ok) return res;
  if (!res.ctx.isStaff) {
    return {
      ok: false,
      response: fail(403, "FORBIDDEN", "Aksi ini hanya untuk verifier atau admin."),
    };
  }
  return res;
}

export async function requireAdmin(): Promise<
  { ok: true; ctx: AuthContext } | { ok: false; response: NextResponse }
> {
  const res = await getAuthContext();
  if (!res.ok) return res;
  if (!res.ctx.isAdmin) {
    return {
      ok: false,
      response: fail(403, "FORBIDDEN", "Aksi ini hanya untuk admin."),
    };
  }
  return res;
}

export async function writeAuditLog(entry: {
  actorId: string;
  action: string;
  tableName: string;
  recordId?: string | null;
  oldData?: unknown;
  newData?: unknown;
}): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from("audit_logs").insert({
    actor_id: entry.actorId,
    action: entry.action,
    table_name: entry.tableName,
    record_id: entry.recordId ?? null,
    old_data: entry.oldData ?? null,
    new_data: entry.newData ?? null,
  });
  if (error) {
    throw new Error(`Audit log gagal ditulis (${entry.tableName}/${entry.action}): ${error.message}`);
  }
}

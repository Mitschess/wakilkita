import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin, writeAuditLog, type AppRole } from "@/lib/api/auth";
import { fail, handleSupabaseError, isUuid, ok, parseJsonBody } from "@/lib/api/http";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES: AppRole[] = ["user", "verifier", "admin"];

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const admin = createAdminClient();
    const [usersRes, profilesRes, rolesRes] = await Promise.all([
      admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
      admin.from("profiles").select("id, display_name, avatar_url, created_at"),
      admin.from("user_roles").select("user_id, role, granted_at"),
    ]);

    if (usersRes.error) return fail(500, "AUTH_LIST_FAILED", usersRes.error.message);
    if (profilesRes.error) return handleSupabaseError(profilesRes.error);
    if (rolesRes.error) return handleSupabaseError(rolesRes.error);

    const profileMap = new Map(
      (profilesRes.data ?? []).map((p) => [p.id, p]),
    );
    const roleMap = new Map<string, AppRole[]>();
    for (const r of rolesRes.data ?? []) {
      const list = roleMap.get(r.user_id) ?? [];
      list.push(r.role as AppRole);
      roleMap.set(r.user_id, list);
    }

    const users = (usersRes.data?.users ?? []).map((u) => {
      const prof = profileMap.get(u.id);
      return {
        id: u.id,
        email: u.email ?? null,
        display_name: prof?.display_name ?? u.user_metadata?.full_name ?? null,
        roles: roleMap.get(u.id) ?? ["user"],
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at ?? null,
      };
    });

    return ok(users, { total: users.length });
  } catch (e) {
    return fail(500, "USERS_FETCH_FAILED", e instanceof Error ? e.message : "Gagal memuat pengguna.");
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const user_id = typeof body.user_id === "string" ? body.user_id.trim() : "";
  const role = typeof body.role === "string" ? body.role.trim() : "";
  const action = body.action === "revoke" ? "revoke" : "grant";

  if (!isUuid(user_id) || !ALLOWED_ROLES.includes(role as AppRole)) {
    return fail(400, "VALIDATION_ERROR", "Field 'user_id' (UUID) dan 'role' (user|verifier|admin) wajib valid.");
  }

  // Cegah admin menghapus role admin miliknya sendiri agar tidak terkunci
  if (user_id === auth.ctx.userId && role === "admin" && action === "revoke") {
    return fail(400, "SELF_DEMOTE_FORBIDDEN", "Tidak dapat mencabut role admin dari akun Anda sendiri.");
  }

  const admin = createAdminClient();
  const { data: beforeRows } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", user_id);

  if (action === "grant") {
    const { error } = await admin
      .from("user_roles")
      .upsert(
        { user_id, role, granted_by: auth.ctx.userId },
        { onConflict: "user_id,role" },
      );
    if (error) return handleSupabaseError(error);
  } else {
    const { error } = await admin
      .from("user_roles")
      .delete()
      .eq("user_id", user_id)
      .eq("role", role);
    if (error) return handleSupabaseError(error);
  }

  const { data: afterRows } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", user_id);

  await writeAuditLog({
    actorId: auth.ctx.userId,
    action: action === "grant" ? "grant_role" : "revoke_role",
    tableName: "user_roles",
    recordId: user_id,
    oldData: (beforeRows ?? []).map((r) => r.role),
    newData: (afterRows ?? []).map((r) => r.role),
  });

  return ok({
    user_id,
    roles: (afterRows ?? []).map((r) => r.role),
  });
}

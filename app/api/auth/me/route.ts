import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ok } from "@/lib/api/http";
import type { AppRole } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return ok({
      configured: false,
      authenticated: false,
      user: null,
      roles: [] as AppRole[],
      isAdmin: false,
      isStaff: false,
    });
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return ok({
        configured: true,
        authenticated: false,
        user: null,
        roles: [] as AppRole[],
        isAdmin: false,
        isStaff: false,
      });
    }

    const { data: roleRows } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name, avatar_url")
      .eq("id", user.id)
      .maybeSingle();

    const roles = (roleRows ?? []).map((r) => r.role as AppRole);
    const isAdmin = roles.includes("admin");
    const isStaff = isAdmin || roles.includes("verifier");

    return ok({
      configured: true,
      authenticated: true,
      user: {
        id: user.id,
        email: user.email ?? null,
        displayName: profile?.display_name ?? user.user_metadata?.full_name ?? null,
        avatarUrl: profile?.avatar_url ?? null,
      },
      roles,
      isAdmin,
      isStaff,
    });
  } catch {
    return ok({
      configured: true,
      authenticated: false,
      user: null,
      roles: [] as AppRole[],
      isAdmin: false,
      isStaff: false,
    });
  }
}

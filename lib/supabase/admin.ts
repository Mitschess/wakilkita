// Supabase dengan secret/service_role key — MELEWATI RLS.
// Hanya untuk kode server tepercaya: seed data, pipeline berita, penerapan
// proposed_updates, dan penulisan audit_logs. `server-only` membuat build gagal
// jika file ini tidak sengaja diimpor dari Client Component.
import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseSecretKey, getSupabaseUrl } from "./env";

export function createAdminClient() {
  return createSupabaseClient(getSupabaseUrl(), getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

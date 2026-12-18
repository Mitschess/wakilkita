// Supabase untuk browser (Client Component). Memakai publishable/anon key,
// sehingga semua akses dibatasi oleh RLS.
import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicKey, getSupabaseUrl } from "./env";

export function createClient() {
  return createBrowserClient(getSupabaseUrl(), getSupabasePublicKey());
}

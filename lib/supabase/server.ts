// Supabase untuk server (Server Component, Route Handler, Server Action).
// Membawa sesi pengguna dari cookie, jadi RLS berjalan sebagai pengguna tersebut
// (anonim untuk pengunjung, atau admin/verifier jika sudah login).
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicKey, getSupabaseUrl } from "./env";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(getSupabaseUrl(), getSupabasePublicKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Dipanggil dari Server Component (cookie read-only). Aman diabaikan;
          // refresh sesi nanti ditangani proxy.ts saat fitur login ditambahkan.
        }
      },
    },
  });
}

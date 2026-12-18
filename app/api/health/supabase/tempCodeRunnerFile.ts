import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

// GET /api/health/supabase
// Memeriksa: (1) env terisi, (2) koneksi ke Supabase berhasil, (3) skema sudah dimigrasi.
// Tidak membocorkan key atau isi data.
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, step: "env", message: "NEXT_PUBLIC_SUPABASE_URL / PUBLISHABLE_KEY belum diisi di .env.local." },
      { status: 503 },
    );
  }

  try {
    const supabase = await createClient();
    // `parties` dapat dibaca publik oleh RLS, jadi cocok sebagai ping.
    const { count, error } = await supabase
      .from("parties")
      .select("id", { count: "exact", head: true })
      .abortSignal(AbortSignal.timeout(8000)); // jangan menggantung jika Supabase tidak terjangkau

    if (error) {
      const schemaMissing = error.code === "PGRST205" || error.code === "42P01";
      return NextResponse.json(
        {
          ok: false,
          step: schemaMissing ? "schema" : "query",
          message: schemaMissing
            ? "Terhubung ke Supabase, tetapi tabel belum ada. Jalankan supabase/migrations/20261218000000_init_politrack.sql di SQL Editor."
            : error.message,
          code: error.code,
        },
        { status: 503 },
      );
    }

    return NextResponse.json({ ok: true, connected: true, schema: "ok", parties: count ?? 0 });
  } catch (e) {
    return NextResponse.json(
      { ok: false, step: "connect", message: e instanceof Error ? e.message : "Gagal terhubung." },
      { status: 503 },
    );
  }
}

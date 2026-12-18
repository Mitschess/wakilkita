import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

// GET /api/health/supabase
// Memeriksa: (1) env terisi, (2) koneksi ke Supabase berhasil, (3) skema sudah dimigrasi.
// Tidak membocorkan key atau isi data.
export const dynamic = "force-dynamic";

function hintFor(status: number | undefined, code: string | undefined, message: string): string {
  if (code === "PGRST205" || code === "42P01" || status === 404) {
    return "Terhubung, tetapi tabel 'parties' tidak ditemukan. Jalankan supabase/migrations/20261218000000_init_politrack.sql di SQL Editor dan pastikan tidak ada error.";
  }
  if (status === 401 || status === 403 || /api key|jwt|unauthor/i.test(message)) {
    return "Key ditolak. Pastikan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY berisi key publishable (sb_publishable_...) atau anon dari project yang SAMA dengan URL-nya, tanpa spasi/tanda kutip, lalu restart npm run dev.";
  }
  if (/fetch failed|ENOTFOUND|ECONN|timeout|abort/i.test(message)) {
    return "Tidak bisa menjangkau Supabase. Periksa NEXT_PUBLIC_SUPABASE_URL (format https://<ref>.supabase.co) dan koneksi internet.";
  }
  return "Error tidak dikenali. Lihat field 'status', 'code', dan 'message'.";
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, step: "env", message: "NEXT_PUBLIC_SUPABASE_URL / PUBLISHABLE_KEY belum diisi di .env.local." },
      { status: 503 },
    );
  }

  try {
    const supabase = await createClient();
    // GET biasa (bukan HEAD) agar isi error dari Supabase ikut terbaca.
    // `parties` dapat dibaca publik oleh RLS, jadi cocok sebagai ping.
    const { data, error, status } = await supabase
      .from("parties")
      .select("id")
      .limit(1)
      .abortSignal(AbortSignal.timeout(8000)); // jangan menggantung jika Supabase tidak terjangkau

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          step: error.code === "PGRST205" || error.code === "42P01" || status === 404 ? "schema" : "query",
          status,
          code: error.code || null,
          message: error.message || "(Supabase tidak mengirim pesan error)",
          hint: hintFor(status, error.code, error.message ?? ""),
        },
        { status: 503 },
      );
    }

    return NextResponse.json({ ok: true, connected: true, schema: "ok", sampleRows: data?.length ?? 0 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Gagal terhubung.";
    return NextResponse.json(
      { ok: false, step: "connect", message, hint: hintFor(undefined, undefined, message) },
      { status: 503 },
    );
  }
}

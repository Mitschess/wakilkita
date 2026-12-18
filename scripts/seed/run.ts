// ============================================================
// POLITRACK — Seed data awal ke Supabase
//
//   npm run db:seed -- --dry-run          hitung baris saja, tidak menulis apa pun
//   npm run db:seed                       isi database (butuh .env.local)
//   npm run db:seed -- --publish-demo     juga menerbitkan rekam jejak 11 profil contoh
//   npm run db:seed -- --force            izinkan jalan lagi walau tabel persons sudah berisi
//
// Memakai SUPABASE_SECRET_KEY (melewati RLS). Jangan dijalankan dari browser.
// ============================================================

import { createClient } from "@supabase/supabase-js";
import { SEED_ORDER, buildSeed, summarize } from "./build";

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const force = args.has("--force");
const publishDemo = args.has("--publish-demo");
const CHUNK = 500;

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

async function main() {
  const seed = buildSeed({ publishDemo });
  const counts = summarize(seed);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  console.log("\nPOLITRACK seed — ringkasan baris yang akan ditulis");
  for (const t of SEED_ORDER) console.log(`  ${t.padEnd(28)} ${String(counts[t]).padStart(6)}`);
  console.log(`  ${"TOTAL".padEnd(28)} ${String(total).padStart(6)}`);
  console.log(
    publishDemo
      ? "\n⚠ --publish-demo aktif: rekam jejak, janji, metrik, dan sikap isu dari 11 profil contoh akan TAMPIL publik.\n  Sumbernya masih placeholder (example.com / beranda situs). Pastikan itu memang yang kamu mau."
      : "\n• Rekam jejak, janji, metrik, dan sikap isu dari 11 profil contoh di-seed sebagai DRAFT (is_published=false).\n  Terbitkan lewat admin setelah sumbernya diverifikasi, atau jalankan ulang dengan --publish-demo.",
  );

  if (dryRun) {
    console.log("\n(dry-run) tidak ada yang ditulis ke database.\n");
    return;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    fail("NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY harus ada di .env.local (lihat .env.example).");
  }

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  // Pengaman: seed memakai upsert dan akan menimpa baris dengan ID yang sama.
  // Setelah admin mulai mengedit data, menjalankan ulang seed bisa menghapus editan itu.
  const { count, error: countError } = await supabase.from("persons").select("id", { count: "exact", head: true });
  if (countError) {
    fail(
      `Tidak bisa membaca tabel persons: ${countError.message || `HTTP ${countError.code}`}.\n` +
        "  Pastikan ketiga file migrasi di supabase/migrations/ sudah dijalankan dan SUPABASE_SECRET_KEY benar.",
    );
  }
  if ((count ?? 0) > 0 && !force) {
    fail(
      `Tabel persons sudah berisi ${count} baris. Seed dihentikan agar editan admin tidak tertimpa.\n` +
        "  Jalankan dengan --force jika memang ingin menimpa.",
    );
  }

  console.log("\nMenulis ke Supabase…");
  for (const table of SEED_ORDER) {
    const rows = seed[table];
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK);
      const { error } = await supabase.from(table).upsert(chunk, { onConflict: "id" });
      if (error) {
        fail(
          `Gagal menulis ${table} (baris ${i + 1}–${i + chunk.length}): ${error.message}\n` +
            `  code=${error.code}${error.details ? `\n  detail=${error.details}` : ""}${error.hint ? `\n  hint=${error.hint}` : ""}\n` +
            "  Tabel sebelumnya sudah tertulis; aman dijalankan ulang dengan --force setelah masalahnya diperbaiki.",
        );
      }
    }
    console.log(`  ✓ ${table.padEnd(28)} ${String(rows.length).padStart(6)}`);
  }
  console.log("\n✔ Seed selesai.\n");
}

main().catch((e) => fail(e instanceof Error ? e.message : String(e)));

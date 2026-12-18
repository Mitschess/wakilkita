// UUID v5 deterministik (RFC 4122) tanpa dependensi tambahan.
// Nama yang sama selalu menghasilkan UUID yang sama → seed bisa dijalankan ulang
// (upsert) tanpa menggandakan data, dan relasi antartabel bisa dihitung di memori.
import { createHash } from "node:crypto";

// Namespace tetap untuk POLITRACK. JANGAN diubah setelah data di-seed.
const NAMESPACE = "6f2a1c52-0f5b-4d6e-9d0e-3b7f9a1c2e40";
const nsBytes = Buffer.from(NAMESPACE.replace(/-/g, ""), "hex");

export function uuid(name: string): string {
  const hash = createHash("sha1").update(nsBytes).update(name, "utf8").digest();
  const b = Buffer.from(hash.subarray(0, 16));
  b[6] = (b[6] & 0x0f) | 0x50; // versi 5
  b[8] = (b[8] & 0x3f) | 0x80; // varian RFC 4122
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

# WakilKita

Platform literasi politik digital untuk mengagregasikan, memverifikasi, dan menyajikan rekam jejak pejabat/kandidat, janji politik beserta bukti realisasinya, posisi isu strategis, profil partai, kuis literasi, serta asisten informasi netral.

## Fitur Utama

- **Direktori Pejabat & Kandidat (`/kandidat`)**: Penelusuran profil pejabat publik & kandidat (Presiden/Wapres, DPR RI, Gubernur, Bupati/Wali Kota) lengkap dengan filter wilayah, jabatan, dan partai.
- **Perbandingan Kandidat (`/bandingkan`)**: Bandingkan rekam jejak, janji politik, dan sikap isu antar kandidat secara berdampingan.
- **Isu Strategis & Kuis (`/isu`, `/quiz`)**: Pemetaan posisi tokoh pada isu strategis publik serta kuis edukatif untuk mencocokkan preferensi isu.
- **Partai Politik & Literasi (`/partai`, `/literasi`, `/pemilu-101`)**: Direktori partai politik, artikel literasi, glosarium istilah pemilu, dan panduan pemilu.
- **Asisten WakilKita (`/asisten`)**: Asisten berbasis basis data internal WakilKita + ringkasan Wikipedia tanpa bias rekomendasi politik.
- **Admin Dashboard & Verifikasi (`/admin`)**: Panel kurasi CRUD data, manajemen sumber berita, antrean verifikasi `proposed_updates` dengan diff sebelum/sesudah, dan audit log atomik.
- **News Intelligence Pipeline (`/api/cron/news-sync`)**: Penarikan artikel otomatis dari sumber berita & portal resmi, deduplikasi, ekstraksi entitas/klaim AI, dan pembuatan usulan pembaruan terstruktur.

## Menjalankan Secara Lokal

### 1. Prasyarat
- Node.js 20+ dan npm
- Proyek Supabase aktif

### 2. Instalasi Dependensi
```bash
npm install
```

### 3. Konfigurasi `.env.local`
```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-or-anon-key>
SUPABASE_SECRET_KEY=<service-role-or-secret-key>

# Opsional: aktifkan fallback data mock eksplisit jika tidak memakai Supabase
# WAKILKITA_ALLOW_MOCK_FALLBACK=true

# Opsional: API key LLM untuk ekstraksi pipeline berita
# OPENAI_API_KEY=...
# ANTHROPIC_API_KEY=...
# GEMINI_API_KEY=...
# CRON_SECRET=...
```

### 4. Migrasi & Seed Database
Jalankan file migrasi SQL di folder `supabase/migrations/` secara berurutan pada Supabase SQL Editor, lalu jalankan seed:
```bash
npm run db:seed
```

### 5. Perintah Pengembangan & Pengujian
```bash
npm run dev     # Menjalankan server Next.js di http://localhost:3000
npm run test    # Menjalankan unit/integration test
npm run lint    # Memeriksa ESLint
npm run build   # Build produksi Next.js
```

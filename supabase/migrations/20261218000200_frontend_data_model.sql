-- ============================================================
-- POLITRACK — Melengkapi model data untuk kebutuhan frontend
--
-- Skema awal belum menampung beberapa data yang sudah tampil di aplikasi:
--   * profil partai (ideologi, visi-misi, hasil pemilu, rekam jejak partai)
--   * detail isu strategis (ringkasan, konteks, dasar hukum, sub-isu)
--   * data tambahan jabatan (wakil, komisi DPR, suara, PAW)
--   * data tambahan tokoh (pendidikan, pekerjaan, organisasi)
--   * penerbit/tanggal sumber pada tabel sumber janji, bukti, metrik, sikap isu
-- Semua perubahan bersifat ADITIF: tidak ada kolom/tabel lama yang dihapus.
-- Tabel baru membawa RLS + GRANT sendiri.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. persons: profil ringkas
-- ------------------------------------------------------------
alter table public.persons
  add column if not exists education text[] not null default '{}',
  add column if not exists occupation text[] not null default '{}',
  add column if not exists organizations text[] not null default '{}',
  add column if not exists public_positions text[] not null default '{}';

-- ------------------------------------------------------------
-- 2. appointments
--    * start_date boleh kosong: anggota DPR hasil PAW belum tercatat tanggal pelantikannya
--    * details: data tambahan per jabatan (wakil kepala daerah, komisi, jumlah suara, dapil, PAW)
-- ------------------------------------------------------------
alter table public.appointments alter column start_date drop not null;
alter table public.appointments add column if not exists details jsonb not null default '{}'::jsonb;

-- ------------------------------------------------------------
-- 3. track_records & performance_metrics
-- ------------------------------------------------------------
-- UI menampilkan "klaim" dan "linimasa" sebagai dua daftar terpisah.
alter table public.track_records
  add column if not exists entry_kind text not null default 'claim'
  check (entry_kind in ('claim', 'timeline'));

alter table public.performance_metrics add column if not exists period_label text;

-- ------------------------------------------------------------
-- 4. parties: profil lengkap
-- ------------------------------------------------------------
alter table public.parties
  add column if not exists secondary_color text,
  add column if not exists founded_year smallint check (founded_year is null or founded_year between 1800 and 2200),
  add column if not exists chairman text,
  add column if not exists ideology text[] not null default '{}',
  add column if not exists spectrum text check (spectrum is null or spectrum in ('kiri','tengah-kiri','tengah','tengah-kanan','kanan')),
  add column if not exists description text,
  add column if not exists vision text,
  add column if not exists mission text[] not null default '{}',
  add column if not exists key_programs text[] not null default '{}',
  add column if not exists focus_areas text[] not null default '{}',
  add column if not exists head_office text,
  add column if not exists dpr_seats_2024 smallint check (dpr_seats_2024 is null or dpr_seats_2024 >= 0),
  add column if not exists member_count text;

create table if not exists public.party_track_records (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties(id) on delete cascade,
  year smallint not null,
  title text not null,
  description text not null,
  category text not null check (category in ('prestasi','kontroversi','kebijakan','pemilu')),
  sentiment text not null check (sentiment in ('positive','negative','neutral')),
  created_at timestamptz not null default now()
);
create index if not exists party_track_records_party_idx on public.party_track_records(party_id, year desc);

create table if not exists public.party_election_results (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties(id) on delete cascade,
  year smallint not null,
  election_type text not null,
  votes bigint check (votes is null or votes >= 0),
  percentage numeric(5,2) check (percentage is null or percentage between 0 and 100),
  seats integer check (seats is null or seats >= 0),
  total_seats integer check (total_seats is null or total_seats >= 0),
  rank smallint check (rank is null or rank > 0),
  created_at timestamptz not null default now(),
  unique (party_id, year, election_type)
);

-- ------------------------------------------------------------
-- 5. issues: detail isu strategis + sumbernya
-- ------------------------------------------------------------
alter table public.issues
  add column if not exists summary text,
  add column if not exists context text,
  add column if not exists related_law text,
  add column if not exists sub_issues jsonb not null default '[]'::jsonb;

-- ------------------------------------------------------------
-- 6. Tabel sumber: samakan kolomnya dengan track_record_sources
--    (penerbit via news_source_id, tanggal terbit, tanggal akses)
-- ------------------------------------------------------------
create table if not exists public.issue_sources (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  news_article_id uuid references public.news_articles(id) on delete set null,
  source_url text,
  source_title text,
  evidence_excerpt text,
  created_at timestamptz not null default now()
);
create index if not exists issue_sources_issue_idx on public.issue_sources(issue_id);

do $$
declare t text;
begin
  foreach t in array array[
    'promise_sources','promise_evidence_sources','performance_metric_sources',
    'issue_stance_sources','issue_sources'
  ] loop
    execute format('alter table public.%I add column if not exists news_source_id uuid references public.news_sources(id) on delete set null', t);
    execute format('alter table public.%I add column if not exists published_at timestamptz', t);
    execute format('alter table public.%I add column if not exists accessed_at timestamptz', t);
  end loop;
end $$;

-- Berita terverifikasi pada sikap isu membawa status verifikasinya sendiri.
alter table public.issue_stance_sources
  add column if not exists verification_status public.verification_status not null default 'unverified';

-- ------------------------------------------------------------
-- 7. RLS untuk tabel baru
-- ------------------------------------------------------------
alter table public.party_track_records enable row level security;
alter table public.party_election_results enable row level security;
alter table public.issue_sources enable row level security;

create policy "party_track_records_public_read" on public.party_track_records for select to anon, authenticated using (true);
create policy "party_track_records_staff_manage" on public.party_track_records for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "party_election_results_public_read" on public.party_election_results for select to anon, authenticated using (true);
create policy "party_election_results_staff_manage" on public.party_election_results for all to authenticated using (public.is_staff()) with check (public.is_staff());

create policy "issue_sources_read" on public.issue_sources for select to anon, authenticated using (
  exists (select 1 from public.issues i where i.id = issue_id and i.is_published) or public.is_staff()
);
create policy "issue_sources_staff_manage" on public.issue_sources for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- ------------------------------------------------------------
-- 8. GRANT untuk tabel baru (lihat 20261218000100_grants.sql)
-- ------------------------------------------------------------
grant select on public.party_track_records, public.party_election_results, public.issue_sources to anon;
grant select, insert, update, delete on public.party_track_records, public.party_election_results, public.issue_sources to authenticated;
grant select, insert, update, delete on public.party_track_records, public.party_election_results, public.issue_sources to service_role;

commit;

-- ============================================================
-- POLITRACK - Complete PostgreSQL schema for Supabase
-- Target: Indonesia | PostgreSQL / Supabase
-- Run in Supabase SQL Editor on a NEW project/schema.
-- This script creates tables, constraints, indexes, triggers,
-- helper functions, and baseline RLS policies.
-- ============================================================

begin;

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1. ENUM TYPES
-- ------------------------------------------------------------
create type public.app_role as enum ('user', 'verifier', 'admin');
create type public.verification_status as enum ('verified', 'partially_verified', 'needs_review', 'unverified', 'rejected');
create type public.factual_status as enum ('confirmed', 'alleged', 'disputed', 'opinion');
create type public.promise_status as enum ('not_started', 'in_progress', 'partially_realized', 'realized', 'not_realized', 'unverifiable');
create type public.proposal_status as enum ('pending', 'under_review', 'approved', 'rejected', 'applied');
create type public.proposal_operation as enum ('insert', 'update', 'close_appointment');
create type public.report_status as enum ('pending', 'reviewing', 'resolved', 'rejected');

-- ------------------------------------------------------------
-- 2. USER / ACCESS MANAGEMENT
-- Supabase Auth handles credentials. Never store passwords here.
-- ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'user',
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'user') on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- ------------------------------------------------------------
-- 3. INDONESIAN GOVERNMENT REFERENCE DATA
-- ------------------------------------------------------------
create table public.regions (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.regions(id) on delete restrict,
  official_code text unique,
  name text not null,
  region_type text not null check (region_type in ('country','province','regency','city','district','village')),
  created_at timestamptz not null default now(),
  unique (parent_id, name, region_type)
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.organizations(id) on delete restrict,
  region_id uuid references public.regions(id) on delete set null,
  name text not null,
  slug text unique,
  organization_type text not null,
  description text,
  website_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.positions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  position_level text,
  position_type text,
  description text,
  is_elected boolean not null default false,
  created_at timestamptz not null default now(),
  unique (name, position_level)
);

-- ------------------------------------------------------------
-- 4. PEOPLE, PARTIES, ELECTIONS, CANDIDACIES
-- ------------------------------------------------------------
create table public.persons (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  slug text not null unique,
  photo_url text,
  biography text,
  birth_date date,
  birth_place text,
  aliases text[] not null default '{}',
  public_profile_url text,
  profile_depth text not null default 'directory' check (profile_depth in ('directory','full')),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index persons_full_name_idx on public.persons using gin (to_tsvector('simple', full_name));
create index persons_aliases_idx on public.persons using gin (aliases);

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  short_name text,
  slug text unique,
  color text,
  logo_url text,
  website_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.elections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  election_type text not null,
  year smallint not null check (year between 1900 and 2200),
  region_id uuid references public.regions(id) on delete set null,
  start_date date,
  end_date date,
  description text,
  created_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.constituencies (
  id uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.elections(id) on delete restrict,
  region_id uuid references public.regions(id) on delete set null,
  name text not null,
  province_name text,
  city_name text,
  constituency_code text,
  created_at timestamptz not null default now(),
  unique (election_id, name)
);

create table public.candidacies (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  election_id uuid not null references public.elections(id) on delete restrict,
  party_id uuid references public.parties(id) on delete set null,
  constituency_id uuid references public.constituencies(id) on delete set null,
  candidate_number text,
  candidacy_role text not null,
  result_status text,
  vote_count bigint check (vote_count is null or vote_count >= 0),
  vision_mission text,
  programs text[] not null default '{}',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (person_id, election_id, candidacy_role)
);

-- ------------------------------------------------------------
-- 5. APPOINTMENTS / GOVERNMENT OFFICE HISTORY
-- ------------------------------------------------------------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  position_id uuid not null references public.positions(id) on delete restrict,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  region_id uuid references public.regions(id) on delete set null,
  start_date date not null,
  end_date date,
  is_acting boolean not null default false,
  appointment_status text not null default 'active' check (appointment_status in ('active','completed','resigned','dismissed','replaced','unknown')),
  appointment_reference text,
  notes text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index appointments_person_idx on public.appointments(person_id);
create index appointments_position_org_idx on public.appointments(position_id, organization_id);
create index appointments_dates_idx on public.appointments(start_date, end_date);
-- Deliberately no global unique-active index: acting/interim office holders can overlap.

-- ------------------------------------------------------------
-- 6. NEWS SOURCES AND INGESTION
-- ------------------------------------------------------------
create table public.news_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  source_type text not null check (source_type in ('government','state_institution','public_document','media','civil_society','candidate_statement','other')),
  publisher text,
  base_url text,
  source_level smallint check (source_level between 1 and 5),
  reliability_note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.source_feeds (
  id uuid primary key default gen_random_uuid(),
  news_source_id uuid not null references public.news_sources(id) on delete restrict,
  feed_url text not null unique,
  feed_type text not null check (feed_type in ('rss','api','web','official_portal')),
  keywords text[] not null default '{}',
  fetch_interval_minutes integer not null default 60 check (fetch_interval_minutes > 0),
  last_fetched_at timestamptz,
  last_fetch_status text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.news_articles (
  id uuid primary key default gen_random_uuid(),
  news_source_id uuid references public.news_sources(id) on delete set null,
  feed_id uuid references public.source_feeds(id) on delete set null,
  title text not null,
  url text not null,
  canonical_url text unique,
  content text,
  summary text,
  author text,
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  content_hash text,
  language text not null default 'id',
  processing_status text not null default 'pending' check (processing_status in ('pending','fetched','processing','processed','failed','ignored')),
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);
create index news_articles_published_idx on public.news_articles(published_at desc);
create index news_articles_processing_idx on public.news_articles(processing_status);
create index news_articles_hash_idx on public.news_articles(content_hash);

create table public.fetch_runs (
  id uuid primary key default gen_random_uuid(),
  feed_id uuid references public.source_feeds(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running','success','partial','failed')),
  articles_found integer not null default 0 check (articles_found >= 0),
  articles_inserted integer not null default 0 check (articles_inserted >= 0),
  error_message text
);

-- ------------------------------------------------------------
-- 7. CLAIMS / TRACK RECORDS / EVIDENCE
-- ------------------------------------------------------------
create table public.track_records (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  appointment_id uuid references public.appointments(id) on delete set null,
  title text not null,
  description text not null,
  category text not null check (category in ('achievement','policy','controversy','legal_case','education','career','organizational','public_statement','other')),
  factual_status public.factual_status not null default 'confirmed',
  verification_status public.verification_status not null default 'unverified',
  occurrence_date date,
  period_start date,
  period_end date,
  verification_note text,
  verified_at timestamptz,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end is null or period_start is null or period_end >= period_start)
);
create index track_records_person_idx on public.track_records(person_id);
create index track_records_category_idx on public.track_records(category);
create index track_records_verification_idx on public.track_records(verification_status);

-- ------------------------------------------------------------
-- 8. PROMISES, EVIDENCE, PERFORMANCE METRICS
-- ------------------------------------------------------------
create table public.promises (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  candidacy_id uuid references public.candidacies(id) on delete set null,
  title text not null,
  description text not null,
  sector text,
  target text,
  status public.promise_status not null default 'not_started',
  target_date date,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.promise_evidences (
  id uuid primary key default gen_random_uuid(),
  promise_id uuid not null references public.promises(id) on delete restrict,
  title text not null,
  description text,
  evidence_date date,
  verification_status public.verification_status not null default 'unverified',
  created_at timestamptz not null default now()
);

create table public.performance_metrics (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  appointment_id uuid references public.appointments(id) on delete set null,
  label text not null,
  value text not null,
  unit text,
  description text,
  period_start date,
  period_end date,
  verification_status public.verification_status not null default 'unverified',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end is null or period_start is null or period_end >= period_start)
);

-- ------------------------------------------------------------
-- 9. STRATEGIC ISSUES AND POSITIONS
-- ------------------------------------------------------------
create table public.issues (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  category text,
  description text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.issue_stances (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  issue_id uuid not null references public.issues(id) on delete restrict,
  stance text not null,
  description text,
  statement_date date,
  verification_status public.verification_status not null default 'unverified',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 10. ARTICLE ENTITY MATCHING / AI EXTRACTION
-- ------------------------------------------------------------
create table public.article_mentions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.news_articles(id) on delete cascade,
  person_id uuid references public.persons(id) on delete set null,
  mentioned_name text not null,
  match_confidence numeric(5,4) check (match_confidence between 0 and 1),
  match_method text check (match_method in ('exact_name','alias','entity_matching','manual','unmatched')),
  context text,
  identity_reviewed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (article_id, person_id, mentioned_name)
);
create index article_mentions_person_idx on public.article_mentions(person_id);

create table public.extraction_runs (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.news_articles(id) on delete cascade,
  model_name text,
  prompt_version text,
  extracted_data jsonb not null default '{}'::jsonb,
  processing_status text not null default 'completed' check (processing_status in ('queued','running','completed','failed')),
  error_message text,
  token_usage jsonb,
  processed_at timestamptz not null default now()
);
create index extraction_runs_article_idx on public.extraction_runs(article_id);

-- ------------------------------------------------------------
-- 11. PROPOSED UPDATES / REVIEW / APPLY QUEUE
-- ------------------------------------------------------------
create table public.proposed_updates (
  id uuid primary key default gen_random_uuid(),
  extraction_run_id uuid references public.extraction_runs(id) on delete set null,
  person_id uuid references public.persons(id) on delete set null,
  update_type text not null check (update_type in ('appointment_change','new_appointment','new_track_record','track_record_update','new_promise_evidence','new_performance_metric','other')),
  target_table text not null,
  target_id uuid,
  operation public.proposal_operation not null,
  proposed_data jsonb not null,
  confidence numeric(5,4) check (confidence between 0 and 1),
  status public.proposal_status not null default 'pending',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  applied_at timestamptz,
  applied_by uuid references auth.users(id) on delete set null,
  rejection_reason text
);
create index proposed_updates_status_idx on public.proposed_updates(status, created_at desc);
create index proposed_updates_person_idx on public.proposed_updates(person_id);

create table public.proposed_update_sources (
  id uuid primary key default gen_random_uuid(),
  proposed_update_id uuid not null references public.proposed_updates(id) on delete cascade,
  article_id uuid not null references public.news_articles(id) on delete restrict,
  evidence_excerpt text,
  relevance text,
  created_at timestamptz not null default now(),
  unique (proposed_update_id, article_id)
);

create table public.verification_reviews (
  id uuid primary key default gen_random_uuid(),
  proposed_update_id uuid not null references public.proposed_updates(id) on delete cascade,
  reviewer_id uuid references auth.users(id) on delete set null,
  decision text not null check (decision in ('approved','rejected','needs_more_evidence','request_revision')),
  notes text,
  reviewed_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 12. SOURCE-TO-RECORD LINKS
-- One record can be supported by multiple sources.
-- ------------------------------------------------------------
create table public.track_record_sources (
  id uuid primary key default gen_random_uuid(),
  track_record_id uuid not null references public.track_records(id) on delete cascade,
  news_article_id uuid references public.news_articles(id) on delete set null,
  news_source_id uuid references public.news_sources(id) on delete set null,
  source_url text,
  source_title text,
  published_at timestamptz,
  accessed_at timestamptz not null default now(),
  evidence_excerpt text,
  unique (track_record_id, source_url)
);

create table public.promise_sources (
  id uuid primary key default gen_random_uuid(),
  promise_id uuid not null references public.promises(id) on delete cascade,
  news_article_id uuid references public.news_articles(id) on delete set null,
  source_url text,
  source_title text,
  evidence_excerpt text,
  created_at timestamptz not null default now()
);

create table public.promise_evidence_sources (
  id uuid primary key default gen_random_uuid(),
  promise_evidence_id uuid not null references public.promise_evidences(id) on delete cascade,
  news_article_id uuid references public.news_articles(id) on delete set null,
  source_url text,
  source_title text,
  evidence_excerpt text,
  created_at timestamptz not null default now()
);

create table public.performance_metric_sources (
  id uuid primary key default gen_random_uuid(),
  performance_metric_id uuid not null references public.performance_metrics(id) on delete cascade,
  news_article_id uuid references public.news_articles(id) on delete set null,
  source_url text,
  source_title text,
  evidence_excerpt text,
  created_at timestamptz not null default now()
);

create table public.issue_stance_sources (
  id uuid primary key default gen_random_uuid(),
  issue_stance_id uuid not null references public.issue_stances(id) on delete cascade,
  news_article_id uuid references public.news_articles(id) on delete set null,
  source_url text,
  source_title text,
  evidence_excerpt text,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 13. LITERACY CENTER
-- ------------------------------------------------------------
create table public.literacy_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  excerpt text,
  content text not null,
  category text,
  author_id uuid references auth.users(id) on delete set null,
  author_name text,
  read_time_minutes integer check (read_time_minutes is null or read_time_minutes > 0),
  tags text[] not null default '{}',
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.glossary_terms (
  id uuid primary key default gen_random_uuid(),
  term text not null unique,
  slug text unique,
  definition text not null,
  related_terms text[] not null default '{}',
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 14. USER FEATURES: BOOKMARKS, COMPARISONS, REPORTS
-- ------------------------------------------------------------
create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  person_id uuid references public.persons(id) on delete cascade,
  literacy_article_id uuid references public.literacy_articles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(person_id, literacy_article_id) = 1)
);
create unique index bookmarks_person_unique on public.bookmarks(user_id, person_id) where person_id is not null;
create unique index bookmarks_article_unique on public.bookmarks(user_id, literacy_article_id) where literacy_article_id is not null;

create table public.comparison_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Perbandingan saya',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.comparison_list_items (
  id uuid primary key default gen_random_uuid(),
  comparison_list_id uuid not null references public.comparison_lists(id) on delete cascade,
  person_id uuid not null references public.persons(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (comparison_list_id, person_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  person_id uuid references public.persons(id) on delete set null,
  track_record_id uuid references public.track_records(id) on delete set null,
  news_article_id uuid references public.news_articles(id) on delete set null,
  reason text not null check (reason in ('incorrect_info','invalid_source','outdated','misleading','privacy_violation','needs_verification','other')),
  description text,
  status public.report_status not null default 'pending',
  handled_by uuid references auth.users(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- ------------------------------------------------------------
-- 15. AI ASSISTANT CONVERSATIONS
-- ------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant','system')),
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.chat_message_sources (
  id uuid primary key default gen_random_uuid(),
  chat_message_id uuid not null references public.chat_messages(id) on delete cascade,
  news_article_id uuid references public.news_articles(id) on delete set null,
  source_url text,
  source_title text,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 16. AUDIT LOGS
-- ------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  table_name text not null,
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_record_idx on public.audit_logs(table_name, record_id);

-- ------------------------------------------------------------
-- 17. UPDATED_AT TRIGGER
-- ------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','organizations','persons','parties','candidacies','appointments',
    'news_sources','source_feeds','promises','performance_metrics','issues',
    'issue_stances','literacy_articles','glossary_terms','comparison_lists','conversations'
  ] loop
    execute format('create trigger trg_updated_at_%I before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ------------------------------------------------------------
-- 18. SECURITY HELPERS
-- SECURITY DEFINER avoids recursive RLS when checking roles.
-- ------------------------------------------------------------
create or replace function public.has_role(required_role public.app_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid()) and ur.role = required_role
  );
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role('admin') or public.has_role('verifier');
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role('admin');
$$;

revoke all on function public.has_role(public.app_role) from public;
revoke all on function public.is_staff() from public;
revoke all on function public.is_admin() from public;
grant execute on function public.has_role(public.app_role) to authenticated, anon;
grant execute on function public.is_staff() to authenticated, anon;
grant execute on function public.is_admin() to authenticated, anon;

-- ------------------------------------------------------------
-- 19. ENABLE RLS ON ALL APPLICATION TABLES
-- ------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.regions enable row level security;
alter table public.organizations enable row level security;
alter table public.positions enable row level security;
alter table public.persons enable row level security;
alter table public.parties enable row level security;
alter table public.elections enable row level security;
alter table public.constituencies enable row level security;
alter table public.candidacies enable row level security;
alter table public.appointments enable row level security;
alter table public.news_sources enable row level security;
alter table public.source_feeds enable row level security;
alter table public.news_articles enable row level security;
alter table public.fetch_runs enable row level security;
alter table public.track_records enable row level security;
alter table public.promises enable row level security;
alter table public.promise_evidences enable row level security;
alter table public.performance_metrics enable row level security;
alter table public.issues enable row level security;
alter table public.issue_stances enable row level security;
alter table public.article_mentions enable row level security;
alter table public.extraction_runs enable row level security;
alter table public.proposed_updates enable row level security;
alter table public.proposed_update_sources enable row level security;
alter table public.verification_reviews enable row level security;
alter table public.track_record_sources enable row level security;
alter table public.promise_sources enable row level security;
alter table public.promise_evidence_sources enable row level security;
alter table public.performance_metric_sources enable row level security;
alter table public.issue_stance_sources enable row level security;
alter table public.literacy_articles enable row level security;
alter table public.glossary_terms enable row level security;
alter table public.bookmarks enable row level security;
alter table public.comparison_lists enable row level security;
alter table public.comparison_list_items enable row level security;
alter table public.reports enable row level security;
alter table public.conversations enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_message_sources enable row level security;
alter table public.audit_logs enable row level security;

-- ------------------------------------------------------------
-- 20. RLS POLICIES
-- Public can read only published/reference data.
-- Only staff can manage editorial/AI data. Admin controls roles.
-- ------------------------------------------------------------

-- Profiles and roles
create policy "profiles_select_own_or_staff" on public.profiles for select to authenticated using (id = (select auth.uid()) or public.is_staff());
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "roles_select_own_or_admin" on public.user_roles for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy "roles_admin_manage" on public.user_roles for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Public reference tables
create policy "regions_public_read" on public.regions for select to anon, authenticated using (true);
create policy "regions_staff_manage" on public.regions for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "organizations_public_read" on public.organizations for select to anon, authenticated using (is_active or public.is_staff());
create policy "organizations_staff_manage" on public.organizations for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "positions_public_read" on public.positions for select to anon, authenticated using (true);
create policy "positions_staff_manage" on public.positions for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "parties_public_read" on public.parties for select to anon, authenticated using (true);
create policy "parties_staff_manage" on public.parties for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "elections_public_read" on public.elections for select to anon, authenticated using (true);
create policy "elections_staff_manage" on public.elections for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "constituencies_public_read" on public.constituencies for select to anon, authenticated using (true);
create policy "constituencies_staff_manage" on public.constituencies for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- Public published political data
create policy "persons_published_read" on public.persons for select to anon, authenticated using (is_published or public.is_staff());
create policy "persons_staff_manage" on public.persons for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "candidacies_published_read" on public.candidacies for select to anon, authenticated using (is_published or public.is_staff());
create policy "candidacies_staff_manage" on public.candidacies for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "appointments_published_read" on public.appointments for select to anon, authenticated using (is_published or public.is_staff());
create policy "appointments_staff_manage" on public.appointments for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "track_records_published_read" on public.track_records for select to anon, authenticated using (is_published and verification_status in ('verified','partially_verified') or public.is_staff());
create policy "track_records_staff_manage" on public.track_records for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "promises_published_read" on public.promises for select to anon, authenticated using (is_published or public.is_staff());
create policy "promises_staff_manage" on public.promises for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "promise_evidences_public_read" on public.promise_evidences for select to anon, authenticated using (verification_status in ('verified','partially_verified') or public.is_staff());
create policy "promise_evidences_staff_manage" on public.promise_evidences for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "metrics_published_read" on public.performance_metrics for select to anon, authenticated using (is_published and verification_status in ('verified','partially_verified') or public.is_staff());
create policy "metrics_staff_manage" on public.performance_metrics for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "issues_published_read" on public.issues for select to anon, authenticated using (is_published or public.is_staff());
create policy "issues_staff_manage" on public.issues for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "stances_published_read" on public.issue_stances for select to anon, authenticated using (is_published and verification_status in ('verified','partially_verified') or public.is_staff());
create policy "stances_staff_manage" on public.issue_stances for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- Sources and article evidence
create policy "sources_public_read" on public.news_sources for select to anon, authenticated using (is_active or public.is_staff());
create policy "sources_staff_manage" on public.news_sources for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "feeds_staff_only" on public.source_feeds for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "articles_published_read" on public.news_articles for select to anon, authenticated using (is_published or public.is_staff());
create policy "articles_staff_manage" on public.news_articles for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "fetch_runs_staff_only" on public.fetch_runs for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "mentions_staff_only" on public.article_mentions for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "extractions_staff_only" on public.extraction_runs for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- Proposal and review queue: never public
create policy "proposals_staff_only" on public.proposed_updates for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "proposal_sources_staff_only" on public.proposed_update_sources for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "reviews_staff_only" on public.verification_reviews for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- Record source links follow publication state of parent records
create policy "track_sources_read" on public.track_record_sources for select to anon, authenticated using (
  exists (select 1 from public.track_records tr where tr.id = track_record_id and tr.is_published and tr.verification_status in ('verified','partially_verified')) or public.is_staff()
);
create policy "track_sources_staff_manage" on public.track_record_sources for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "promise_sources_read" on public.promise_sources for select to anon, authenticated using (
  exists (select 1 from public.promises p where p.id = promise_id and p.is_published) or public.is_staff()
);
create policy "promise_sources_staff_manage" on public.promise_sources for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "promise_evidence_sources_read" on public.promise_evidence_sources for select to anon, authenticated using (
  exists (select 1 from public.promise_evidences pe where pe.id = promise_evidence_id and pe.verification_status in ('verified','partially_verified')) or public.is_staff()
);
create policy "promise_evidence_sources_staff_manage" on public.promise_evidence_sources for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "metric_sources_read" on public.performance_metric_sources for select to anon, authenticated using (
  exists (select 1 from public.performance_metrics pm where pm.id = performance_metric_id and pm.is_published and pm.verification_status in ('verified','partially_verified')) or public.is_staff()
);
create policy "metric_sources_staff_manage" on public.performance_metric_sources for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "stance_sources_read" on public.issue_stance_sources for select to anon, authenticated using (
  exists (select 1 from public.issue_stances s where s.id = issue_stance_id and s.is_published and s.verification_status in ('verified','partially_verified')) or public.is_staff()
);
create policy "stance_sources_staff_manage" on public.issue_stance_sources for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- Literacy content
create policy "literacy_public_read" on public.literacy_articles for select to anon, authenticated using (is_published or public.is_staff());
create policy "literacy_staff_manage" on public.literacy_articles for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "glossary_public_read" on public.glossary_terms for select to anon, authenticated using (is_published or public.is_staff());
create policy "glossary_staff_manage" on public.glossary_terms for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- User-owned data
create policy "bookmarks_own_manage" on public.bookmarks for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "comparison_lists_own_manage" on public.comparison_lists for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "comparison_items_own_manage" on public.comparison_list_items for all to authenticated using (
  exists (select 1 from public.comparison_lists cl where cl.id = comparison_list_id and cl.user_id = (select auth.uid()))
) with check (
  exists (select 1 from public.comparison_lists cl where cl.id = comparison_list_id and cl.user_id = (select auth.uid()))
);
create policy "reports_submit_authenticated" on public.reports for insert to authenticated with check (reporter_id = (select auth.uid()));
create policy "reports_own_read_or_staff" on public.reports for select to authenticated using (reporter_id = (select auth.uid()) or public.is_staff());
create policy "reports_staff_update" on public.reports for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- AI chat: user can access only own conversations; server-side service role can manage.
create policy "conversations_own_manage" on public.conversations for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "messages_own_access" on public.chat_messages for all to authenticated using (
  exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
) with check (
  exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
);
create policy "message_sources_own_access" on public.chat_message_sources for all to authenticated using (
  exists (select 1 from public.chat_messages m join public.conversations c on c.id = m.conversation_id where m.id = chat_message_id and c.user_id = (select auth.uid()))
) with check (
  exists (select 1 from public.chat_messages m join public.conversations c on c.id = m.conversation_id where m.id = chat_message_id and c.user_id = (select auth.uid()))
);

-- Audit log is staff-readable; inserts should be performed by trusted backend/service role.
create policy "audit_logs_staff_read" on public.audit_logs for select to authenticated using (public.is_staff());

commit;

-- ============================================================
-- POST-SETUP NOTES
-- 1. Promote your own user to admin after signing up:
--    insert into public.user_roles (user_id, role)
--    values ('YOUR-AUTH-USER-UUID', 'admin');
-- 2. Do not expose the Supabase service_role/secret key in browser code.
-- 3. AI ingestion should write proposed_updates, not directly edit
--    appointments or track_records.
-- 4. For publishing a track record, set is_published=true only after
--    verification and source checks.
-- 5. This schema does not automatically seed current office holders;
--    import verified reference data separately.
-- ============================================================

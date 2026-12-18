-- ============================================================
-- WakilKita — Hardening & Pelengkapan Skema Fase 4–7
--   * Tabel Supabase untuk Pemilu 101 & Quiz (menggantikan lib/data statis)
--   * Pengetatan RLS admin vs verifier di level database
--   * Ekstensi kolom entity matching pipeline berita (partai, jabatan, ambigu)
--   * Fungsi RPC transaksional review_and_apply_proposal (audit log atomik)
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. TABEL DATA STATIS -> SUPABASE (PEMILU 101 & QUIZ)
-- ------------------------------------------------------------
create table if not exists public.election_guides (
  id uuid primary key default gen_random_uuid(),
  guide_type text not null check (guide_type in ('pemilu101_step', 'anti_hoax_tip', 'faq', 'institution')),
  sort_order integer not null default 0,
  slug text not null unique,
  title text not null,
  description text not null,
  icon text,
  tips text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists election_guides_type_order_idx
  on public.election_guides(guide_type, sort_order);

create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category text not null,
  category_label text not null,
  category_icon text,
  question text not null,
  options jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists quiz_questions_order_idx
  on public.quiz_questions(sort_order);

drop trigger if exists trg_updated_at_election_guides on public.election_guides;
create trigger trg_updated_at_election_guides
  before update on public.election_guides
  for each row execute function public.set_updated_at();

drop trigger if exists trg_updated_at_quiz_questions on public.quiz_questions;
create trigger trg_updated_at_quiz_questions
  before update on public.quiz_questions
  for each row execute function public.set_updated_at();

alter table public.election_guides enable row level security;
alter table public.quiz_questions enable row level security;

drop policy if exists "election_guides_public_read" on public.election_guides;
create policy "election_guides_public_read" on public.election_guides
  for select to anon, authenticated using (is_published or public.is_staff());

drop policy if exists "election_guides_staff_manage" on public.election_guides;
create policy "election_guides_staff_manage" on public.election_guides
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "quiz_questions_public_read" on public.quiz_questions;
create policy "quiz_questions_public_read" on public.quiz_questions
  for select to anon, authenticated using (is_published or public.is_staff());

drop policy if exists "quiz_questions_staff_manage" on public.quiz_questions;
create policy "quiz_questions_staff_manage" on public.quiz_questions
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

grant select on public.election_guides, public.quiz_questions to anon;
grant select, insert, update, delete on public.election_guides, public.quiz_questions to authenticated, service_role;

-- ------------------------------------------------------------
-- 2. PENGETATAN RLS: ADMIN VS VERIFIER DI LEVEL DATABASE
-- Verifier mengelola kurasi konten & review proposal;
-- Admin mengelola user_roles, sumber berita, feed, fetch_runs, dan audit_logs.
-- ------------------------------------------------------------
drop policy if exists "sources_staff_manage" on public.news_sources;
create policy "sources_admin_manage" on public.news_sources
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "feeds_staff_only" on public.source_feeds;
create policy "feeds_admin_only" on public.source_feeds
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "fetch_runs_staff_only" on public.fetch_runs;
create policy "fetch_runs_admin_only" on public.fetch_runs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "audit_logs_staff_read" on public.audit_logs;
create policy "audit_logs_admin_read" on public.audit_logs
  for select to authenticated using (public.is_admin());

-- ------------------------------------------------------------
-- 3. EKSTENSI PIPELINE ENTITY MATCHING (FASE 6)
-- ------------------------------------------------------------
alter table public.article_mentions
  add column if not exists entity_type text not null default 'person'
    check (entity_type in ('person', 'party', 'position', 'issue', 'other')),
  add column if not exists matched_entity_id uuid,
  add column if not exists ambiguous_candidates jsonb not null default '[]'::jsonb;

alter table public.article_mentions drop constraint if exists article_mentions_match_method_check;
alter table public.article_mentions
  add constraint article_mentions_match_method_check
  check (match_method in ('exact_name', 'alias', 'entity_matching', 'manual', 'ambiguous', 'unmatched'));

-- Izinkan entitas non-person atau entitas unmatched unik per (article_id, entity_type, mentioned_name)
alter table public.article_mentions drop constraint if exists article_mentions_article_id_person_id_mentioned_name_key;
create unique index if not exists article_mentions_article_entity_unique
  on public.article_mentions(article_id, entity_type, mentioned_name);

-- Perluas cakupan tipe update pada proposed_updates untuk Fase 7
alter table public.proposed_updates drop constraint if exists proposed_updates_update_type_check;
alter table public.proposed_updates
  add constraint proposed_updates_update_type_check
  check (
    update_type in (
      'appointment_change',
      'new_appointment',
      'new_track_record',
      'track_record_update',
      'new_promise_evidence',
      'promise_evidence_update',
      'new_performance_metric',
      'new_issue_stance',
      'issue_stance_update',
      'other'
    )
  );

-- ------------------------------------------------------------
-- 4. RPC TRANSAKSIONAL REVIEW & APPLY PROPOSAL (FASE 7)
-- Mengunci baris proposal (FOR UPDATE), menyimpan verification_reviews,
-- mencegah re-approve proposal yang sudah rejected, menerapkan perubahan
-- ke track_records / appointments / promise_evidences / performance_metrics / issue_stances,
-- menautkan sumber berita, dan menulis audit_logs secara atomik.
-- ------------------------------------------------------------
create or replace function public.review_and_apply_proposal(
  p_proposal_id uuid,
  p_reviewer_id uuid,
  p_decision text,
  p_notes text default null,
  p_apply_immediately boolean default true,
  p_edited_data jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prop public.proposed_updates%rowtype;
  v_has_staff boolean;
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_new_status public.proposal_status;
  v_applied_id uuid;
  v_before jsonb := null;
  v_after jsonb := null;
  v_payload jsonb;
  v_sources_linked integer := 0;
  v_source record;
  v_caller_uid uuid := auth.uid();
  v_caller_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  -- Pastikan pemanggil authenticated memanggil atas user_id miliknya sendiri, atau service_role
  if v_caller_role <> 'service_role' then
    if v_caller_uid is null or v_caller_uid <> p_reviewer_id then
      raise exception 'UNAUTHORIZED: Reviewer tidak cocok dengan sesi login.' using errcode = '42501';
    end if;
  end if;

  if p_decision not in ('approved', 'rejected', 'needs_more_evidence', 'request_revision') then
    raise exception 'VALIDATION_ERROR: Decision tidak valid (%).', p_decision using errcode = '22023';
  end if;

  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_reviewer_id and ur.role in ('admin', 'verifier')
  ) into v_has_staff;

  if not v_has_staff then
    raise exception 'FORBIDDEN: Hanya verifier atau admin yang dapat melakukan review.' using errcode = '42501';
  end if;

  -- Kunci baris proposal selama transaksi
  select * into v_prop
  from public.proposed_updates
  where id = p_proposal_id
  for update;

  if not found then
    raise exception 'NOT_FOUND: Proposal tidak ditemukan.' using errcode = 'P0002';
  end if;

  if v_prop.status = 'applied' then
    raise exception 'ALREADY_APPLIED: Proposal sudah diterapkan sebelumnya.' using errcode = 'P0001';
  end if;

  if v_prop.status = 'rejected' and p_decision = 'approved' then
    raise exception 'REJECTED_LOCKED: Proposal berstatus rejected tidak dapat di-approve ulang tanpa alur pengajuan ulang.' using errcode = 'P0001';
  end if;

  if p_decision = 'rejected' and v_notes is null then
    raise exception 'VALIDATION_ERROR: Alasan penolakan (notes) wajib diisi saat menolak proposal.' using errcode = '22023';
  end if;

  insert into public.verification_reviews (
    proposed_update_id, reviewer_id, decision, notes
  ) values (
    p_proposal_id, p_reviewer_id, p_decision, v_notes
  );

  if p_decision = 'rejected' then
    v_new_status := 'rejected';
    update public.proposed_updates
    set status = v_new_status,
        reviewed_at = now(),
        reviewed_by = p_reviewer_id,
        rejection_reason = v_notes
    where id = p_proposal_id
    returning * into v_prop;

    insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
    values (
      p_reviewer_id,
      'reject',
      'proposed_updates',
      p_proposal_id,
      jsonb_build_object('status', 'pending'),
      jsonb_build_object('status', 'rejected', 'rejection_reason', v_notes)
    );

    return jsonb_build_object(
      'proposal', to_jsonb(v_prop),
      'appliedTargetId', null,
      'before', null,
      'after', null,
      'sourcesLinked', 0
    );
  end if;

  if p_decision in ('needs_more_evidence', 'request_revision') then
    v_new_status := 'under_review';
    update public.proposed_updates
    set status = v_new_status,
        reviewed_at = now(),
        reviewed_by = p_reviewer_id,
        rejection_reason = v_notes
    where id = p_proposal_id
    returning * into v_prop;

    insert into public.audit_logs (actor_id, action, table_name, record_id, new_data)
    values (
      p_reviewer_id,
      p_decision,
      'proposed_updates',
      p_proposal_id,
      jsonb_build_object('status', 'under_review', 'decision', p_decision, 'notes', v_notes)
    );

    return jsonb_build_object(
      'proposal', to_jsonb(v_prop),
      'appliedTargetId', null,
      'before', null,
      'after', null,
      'sourcesLinked', 0
    );
  end if;

  -- p_decision = 'approved'
  if not p_apply_immediately then
    v_new_status := 'approved';
    update public.proposed_updates
    set status = v_new_status,
        reviewed_at = now(),
        reviewed_by = p_reviewer_id,
        rejection_reason = null
    where id = p_proposal_id
    returning * into v_prop;

    insert into public.audit_logs (actor_id, action, table_name, record_id, new_data)
    values (
      p_reviewer_id,
      'approve',
      'proposed_updates',
      p_proposal_id,
      jsonb_build_object('status', 'approved', 'notes', v_notes)
    );

    return jsonb_build_object(
      'proposal', to_jsonb(v_prop),
      'appliedTargetId', null,
      'before', null,
      'after', null,
      'sourcesLinked', 0
    );
  end if;

  -- Penerapan atomik ke tabel target
  v_payload := coalesce(v_prop.proposed_data, '{}'::jsonb) || coalesce(p_edited_data, '{}'::jsonb);

  if p_edited_data is not null then
    update public.proposed_updates
    set proposed_data = v_payload
    where id = p_proposal_id;
  end if;

  if v_prop.target_table = 'track_records' then
    if v_prop.operation = 'insert' then
      insert into public.track_records (
        person_id, appointment_id, title, description, category, entry_kind,
        factual_status, verification_status, occurrence_date, period_start, period_end,
        verification_note, verified_at, is_published
      ) values (
        coalesce(nullif(v_payload->>'person_id', '')::uuid, v_prop.person_id),
        nullif(v_payload->>'appointment_id', '')::uuid,
        coalesce(v_payload->>'title', 'Temuan dari berita'),
        coalesce(v_payload->>'description', ''),
        coalesce(v_payload->>'category', 'other'),
        coalesce(v_payload->>'entry_kind', 'claim'),
        coalesce(nullif(v_payload->>'factual_status', '')::public.factual_status, 'confirmed'),
        'verified',
        nullif(v_payload->>'occurrence_date', '')::date,
        nullif(v_payload->>'period_start', '')::date,
        nullif(v_payload->>'period_end', '')::date,
        v_notes,
        now(),
        coalesce((v_payload->>'is_published')::boolean, true)
      )
      returning id, to_jsonb(track_records.*) into v_applied_id, v_after;
    elsif v_prop.operation = 'update' and v_prop.target_id is not null then
      select to_jsonb(tr.*) into v_before from public.track_records tr where tr.id = v_prop.target_id for update;
      if v_before is null then
        raise exception 'TARGET_NOT_FOUND: Target track_records tidak ditemukan.' using errcode = 'P0002';
      end if;
      update public.track_records
      set title = coalesce(v_payload->>'title', title),
          description = coalesce(v_payload->>'description', description),
          verification_status = 'verified',
          verification_note = coalesce(v_notes, verification_note),
          verified_at = now(),
          is_published = coalesce((v_payload->>'is_published')::boolean, is_published)
      where id = v_prop.target_id
      returning id, to_jsonb(track_records.*) into v_applied_id, v_after;
    else
      raise exception 'UNSUPPORTED_OP: Operasi (%) tidak didukung pada track_records.', v_prop.operation;
    end if;

  elsif v_prop.target_table = 'appointments' then
    if v_prop.operation = 'insert' then
      insert into public.appointments (
        person_id, position_id, organization_id, region_id, start_date, end_date,
        is_acting, appointment_status, appointment_reference, notes, is_published, details
      ) values (
        coalesce(nullif(v_payload->>'person_id', '')::uuid, v_prop.person_id),
        (v_payload->>'position_id')::uuid,
        (v_payload->>'organization_id')::uuid,
        nullif(v_payload->>'region_id', '')::uuid,
        nullif(v_payload->>'start_date', '')::date,
        nullif(v_payload->>'end_date', '')::date,
        coalesce((v_payload->>'is_acting')::boolean, false),
        coalesce(v_payload->>'appointment_status', 'active'),
        v_payload->>'appointment_reference',
        coalesce(v_notes, v_payload->>'notes'),
        coalesce((v_payload->>'is_published')::boolean, true),
        coalesce(v_payload->'details', '{}'::jsonb)
      )
      returning id, to_jsonb(appointments.*) into v_applied_id, v_after;
    elsif v_prop.operation in ('update', 'close_appointment') and v_prop.target_id is not null then
      select to_jsonb(a.*) into v_before from public.appointments a where a.id = v_prop.target_id for update;
      if v_before is null then
        raise exception 'TARGET_NOT_FOUND: Target appointments tidak ditemukan.' using errcode = 'P0002';
      end if;
      update public.appointments
      set end_date = case
            when v_prop.operation = 'close_appointment' then coalesce(nullif(v_payload->>'end_date', '')::date, current_date)
            else coalesce(nullif(v_payload->>'end_date', '')::date, end_date)
          end,
          appointment_status = case
            when v_prop.operation = 'close_appointment' then coalesce(v_payload->>'appointment_status', 'completed')
            else coalesce(v_payload->>'appointment_status', appointment_status)
          end,
          notes = coalesce(v_notes, v_payload->>'notes', notes),
          is_published = coalesce((v_payload->>'is_published')::boolean, is_published)
      where id = v_prop.target_id
      returning id, to_jsonb(appointments.*) into v_applied_id, v_after;
    else
      raise exception 'UNSUPPORTED_OP: Operasi (%) tidak didukung pada appointments.', v_prop.operation;
    end if;

  elsif v_prop.target_table = 'promise_evidences' then
    if v_prop.operation = 'insert' then
      insert into public.promise_evidences (
        promise_id, title, description, evidence_date, verification_status
      ) values (
        (v_payload->>'promise_id')::uuid,
        coalesce(v_payload->>'title', 'Bukti realisasi janji'),
        v_payload->>'description',
        nullif(v_payload->>'evidence_date', '')::date,
        coalesce(nullif(v_payload->>'verification_status', '')::public.verification_status, 'verified')
      )
      returning id, to_jsonb(promise_evidences.*) into v_applied_id, v_after;
    elsif v_prop.operation = 'update' and v_prop.target_id is not null then
      select to_jsonb(pe.*) into v_before from public.promise_evidences pe where pe.id = v_prop.target_id for update;
      if v_before is null then
        raise exception 'TARGET_NOT_FOUND: Target promise_evidences tidak ditemukan.' using errcode = 'P0002';
      end if;
      update public.promise_evidences
      set title = coalesce(v_payload->>'title', title),
          description = coalesce(v_payload->>'description', description),
          evidence_date = coalesce(nullif(v_payload->>'evidence_date', '')::date, evidence_date),
          verification_status = coalesce(nullif(v_payload->>'verification_status', '')::public.verification_status, 'verified')
      where id = v_prop.target_id
      returning id, to_jsonb(promise_evidences.*) into v_applied_id, v_after;
    else
      raise exception 'UNSUPPORTED_OP: Operasi (%) tidak didukung pada promise_evidences.', v_prop.operation;
    end if;

  elsif v_prop.target_table = 'performance_metrics' then
    if v_prop.operation = 'insert' then
      insert into public.performance_metrics (
        person_id, appointment_id, label, value, unit, description,
        period_start, period_end, period_label, verification_status, is_published
      ) values (
        coalesce(nullif(v_payload->>'person_id', '')::uuid, v_prop.person_id),
        nullif(v_payload->>'appointment_id', '')::uuid,
        coalesce(v_payload->>'label', 'Indikator Kinerja'),
        coalesce(v_payload->>'value', '-'),
        v_payload->>'unit',
        v_payload->>'description',
        nullif(v_payload->>'period_start', '')::date,
        nullif(v_payload->>'period_end', '')::date,
        v_payload->>'period_label',
        coalesce(nullif(v_payload->>'verification_status', '')::public.verification_status, 'verified'),
        coalesce((v_payload->>'is_published')::boolean, true)
      )
      returning id, to_jsonb(performance_metrics.*) into v_applied_id, v_after;
    elsif v_prop.operation = 'update' and v_prop.target_id is not null then
      select to_jsonb(pm.*) into v_before from public.performance_metrics pm where pm.id = v_prop.target_id for update;
      if v_before is null then
        raise exception 'TARGET_NOT_FOUND: Target performance_metrics tidak ditemukan.' using errcode = 'P0002';
      end if;
      update public.performance_metrics
      set label = coalesce(v_payload->>'label', label),
          value = coalesce(v_payload->>'value', value),
          unit = coalesce(v_payload->>'unit', unit),
          description = coalesce(v_payload->>'description', description),
          verification_status = 'verified',
          is_published = coalesce((v_payload->>'is_published')::boolean, is_published)
      where id = v_prop.target_id
      returning id, to_jsonb(performance_metrics.*) into v_applied_id, v_after;
    else
      raise exception 'UNSUPPORTED_OP: Operasi (%) tidak didukung pada performance_metrics.', v_prop.operation;
    end if;

  elsif v_prop.target_table = 'issue_stances' then
    if v_prop.operation = 'insert' then
      insert into public.issue_stances (
        person_id, issue_id, stance, description, statement_date, verification_status, is_published
      ) values (
        coalesce(nullif(v_payload->>'person_id', '')::uuid, v_prop.person_id),
        (v_payload->>'issue_id')::uuid,
        coalesce(v_payload->>'stance', ''),
        v_payload->>'description',
        nullif(v_payload->>'statement_date', '')::date,
        coalesce(nullif(v_payload->>'verification_status', '')::public.verification_status, 'verified'),
        coalesce((v_payload->>'is_published')::boolean, true)
      )
      returning id, to_jsonb(issue_stances.*) into v_applied_id, v_after;
    elsif v_prop.operation = 'update' and v_prop.target_id is not null then
      select to_jsonb(ist.*) into v_before from public.issue_stances ist where ist.id = v_prop.target_id for update;
      if v_before is null then
        raise exception 'TARGET_NOT_FOUND: Target issue_stances tidak ditemukan.' using errcode = 'P0002';
      end if;
      update public.issue_stances
      set stance = coalesce(v_payload->>'stance', stance),
          description = coalesce(v_payload->>'description', description),
          statement_date = coalesce(nullif(v_payload->>'statement_date', '')::date, statement_date),
          verification_status = 'verified',
          is_published = coalesce((v_payload->>'is_published')::boolean, is_published)
      where id = v_prop.target_id
      returning id, to_jsonb(issue_stances.*) into v_applied_id, v_after;
    else
      raise exception 'UNSUPPORTED_OP: Operasi (%) tidak didukung pada issue_stances.', v_prop.operation;
    end if;

  else
    raise exception 'UNSUPPORTED_TABLE: Tabel target (%) belum didukung.', v_prop.target_table;
  end if;

  -- Tautkan bukti artikel sumber dari proposed_update_sources ke tabel *_sources terkait
  for v_source in
    select pus.evidence_excerpt, na.id as article_id, na.url, na.title, na.news_source_id, na.published_at
    from public.proposed_update_sources pus
    join public.news_articles na on na.id = pus.article_id
    where pus.proposed_update_id = p_proposal_id
  loop
    if v_prop.target_table = 'track_records' then
      insert into public.track_record_sources (
        track_record_id, news_article_id, news_source_id, source_url, source_title, published_at, evidence_excerpt
      ) values (
        v_applied_id, v_source.article_id, v_source.news_source_id, v_source.url, v_source.title, v_source.published_at, v_source.evidence_excerpt
      )
      on conflict (track_record_id, source_url) do nothing;
      v_sources_linked := v_sources_linked + 1;
    elsif v_prop.target_table = 'promise_evidences' then
      insert into public.promise_evidence_sources (
        promise_evidence_id, news_article_id, news_source_id, source_url, source_title, published_at, evidence_excerpt
      ) values (
        v_applied_id, v_source.article_id, v_source.news_source_id, v_source.url, v_source.title, v_source.published_at, v_source.evidence_excerpt
      );
      v_sources_linked := v_sources_linked + 1;
    elsif v_prop.target_table = 'performance_metrics' then
      insert into public.performance_metric_sources (
        performance_metric_id, news_article_id, news_source_id, source_url, source_title, published_at, evidence_excerpt
      ) values (
        v_applied_id, v_source.article_id, v_source.news_source_id, v_source.url, v_source.title, v_source.published_at, v_source.evidence_excerpt
      );
      v_sources_linked := v_sources_linked + 1;
    elsif v_prop.target_table = 'issue_stances' then
      insert into public.issue_stance_sources (
        issue_stance_id, news_article_id, news_source_id, source_url, source_title, published_at, evidence_excerpt, verification_status
      ) values (
        v_applied_id, v_source.article_id, v_source.news_source_id, v_source.url, v_source.title, v_source.published_at, v_source.evidence_excerpt, 'verified'
      );
      v_sources_linked := v_sources_linked + 1;
    end if;
  end loop;

  update public.proposed_updates
  set status = 'applied',
      target_id = coalesce(v_applied_id, target_id),
      reviewed_at = now(),
      reviewed_by = p_reviewer_id,
      applied_at = now(),
      applied_by = p_reviewer_id,
      rejection_reason = null
  where id = p_proposal_id
  returning * into v_prop;

  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (
    p_reviewer_id,
    'approve_and_apply',
    v_prop.target_table,
    v_applied_id,
    v_before,
    jsonb_build_object('proposalId', p_proposal_id, 'after', v_after, 'notes', v_notes, 'sourcesLinked', v_sources_linked)
  );

  return jsonb_build_object(
    'proposal', to_jsonb(v_prop),
    'appliedTargetId', v_applied_id,
    'before', v_before,
    'after', v_after,
    'sourcesLinked', v_sources_linked
  );
end;
$$;

revoke all on function public.review_and_apply_proposal(uuid, uuid, text, text, boolean, jsonb) from public;
grant execute on function public.review_and_apply_proposal(uuid, uuid, text, text, boolean, jsonb) to authenticated, service_role;

commit;

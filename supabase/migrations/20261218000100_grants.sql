-- ============================================================
-- POLITRACK — GRANT akses tabel untuk Supabase Data API
--
-- Akses ke tabel melewati DUA lapis:
--   1) GRANT  → apakah role (anon/authenticated) boleh menyentuh tabel
--   2) RLS    → baris mana yang boleh dilihat/diubah (sudah ada di migrasi awal)
-- Migrasi awal hanya membuat lapis 2, sehingga anon mendapat
-- "42501 permission denied for table ...". File ini melengkapi lapis 1.
--
-- Prinsip: anon hanya SELECT pada tabel yang memang punya policy baca publik.
-- Tabel baru di migrasi berikutnya WAJIB menyertakan GRANT sendiri.
-- ============================================================

begin;

grant usage on schema public to anon, authenticated, service_role;

-- Pengunjung (anon): baca saja, hanya tabel dengan policy baca publik.
grant select on public.appointments, public.candidacies, public.constituencies, public.elections, public.glossary_terms, public.issue_stance_sources, public.issue_stances, public.issues, public.literacy_articles, public.news_articles, public.news_sources, public.organizations, public.parties, public.performance_metric_sources, public.performance_metrics, public.persons, public.positions, public.promise_evidence_sources, public.promise_evidences, public.promise_sources, public.promises, public.regions, public.track_record_sources, public.track_records to anon;

-- Pengguna login (authenticated): operasi penuh, dibatasi RLS per baris.
grant select, insert, update, delete on public.profiles, public.user_roles, public.regions, public.organizations, public.positions, public.persons, public.parties, public.elections, public.constituencies, public.candidacies, public.appointments, public.news_sources, public.source_feeds, public.news_articles, public.fetch_runs, public.track_records, public.promises, public.promise_evidences, public.performance_metrics, public.issues, public.issue_stances, public.article_mentions, public.extraction_runs, public.proposed_updates, public.proposed_update_sources, public.verification_reviews, public.track_record_sources, public.promise_sources, public.promise_evidence_sources, public.performance_metric_sources, public.issue_stance_sources, public.literacy_articles, public.glossary_terms, public.bookmarks, public.comparison_lists, public.comparison_list_items, public.reports, public.conversations, public.chat_messages, public.chat_message_sources to authenticated;

-- audit_logs: staff hanya boleh membaca; penulisan lewat service role.
grant select on public.audit_logs to authenticated;

-- Server tepercaya (seed, pipeline berita, penerapan proposed_updates).
grant select, insert, update, delete on public.profiles, public.user_roles, public.regions, public.organizations, public.positions, public.persons, public.parties, public.elections, public.constituencies, public.candidacies, public.appointments, public.news_sources, public.source_feeds, public.news_articles, public.fetch_runs, public.track_records, public.promises, public.promise_evidences, public.performance_metrics, public.issues, public.issue_stances, public.article_mentions, public.extraction_runs, public.proposed_updates, public.proposed_update_sources, public.verification_reviews, public.track_record_sources, public.promise_sources, public.promise_evidence_sources, public.performance_metric_sources, public.issue_stance_sources, public.literacy_articles, public.glossary_terms, public.bookmarks, public.comparison_lists, public.comparison_list_items, public.reports, public.conversations, public.chat_messages, public.chat_message_sources, public.audit_logs to service_role;

commit;

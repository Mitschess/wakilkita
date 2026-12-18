"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Clock,
  Cpu,
  ExternalLink,
  Play,
  RefreshCw,
  Rss,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { Card, Chip, Pagination, buttonClass } from "@/components/ui/kit";
import { AdminModal, Field, StatusBadge, apiJson, inputClass, textareaClass } from "./AdminShared";

// ============================================================
// FASE 6: NEWS INTELLIGENCE PIPELINE PANEL
// ============================================================
interface PipelineData {
  feeds: {
    id: string;
    feed_url: string;
    feed_type: string;
    last_fetched_at: string | null;
    last_fetch_status: string | null;
    is_active: boolean;
    news_sources?: { name: string; base_url: string | null; source_type: string } | null;
  }[];
  fetchRuns: {
    id: string;
    started_at: string;
    status: string;
    articles_found: number;
    articles_inserted: number;
    error_message: string | null;
    source_feeds?: { feed_url: string; news_sources?: { name: string } | null } | null;
  }[];
  articles: {
    id: string;
    title: string;
    url: string;
    published_at: string | null;
    fetched_at: string;
    processing_status: string;
    news_sources?: { name: string } | null;
    article_mentions?: {
      id: string;
      mentioned_name: string;
      match_confidence: number;
      persons?: { full_name: string } | null;
    }[];
  }[];
  counts: {
    feeds: number;
    articles: number;
    mentions: number;
    extractions: number;
  };
}

export function PipelinePanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [data, setData] = useState<PipelineData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ ok: true; data: PipelineData }>("/api/admin/pipeline");
      setData(res.data);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat status pipeline.");
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const runAction = async (payload: Record<string, unknown>, successMsg: string, idKey?: string) => {
    if (idKey) setBusyId(idKey);
    else setSyncing(true);
    try {
      const res = await apiJson<{ ok: true; data: Record<string, unknown> }>("/api/admin/pipeline", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const d = res.data;
      if (typeof d.articlesInserted === "number") {
        onNotify(
          `${successMsg} (+${d.articlesInserted} artikel baru, ${d.proposalsCreated ?? 0} usulan verifikasi).`,
        );
      } else {
        onNotify(successMsg);
      }
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Aksi pipeline gagal.");
    } finally {
      setSyncing(false);
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-xl text-ink flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-sage" />
            News Intelligence Pipeline
          </h3>
          <p className="text-xs text-ink-muted">
            Mengambil berita dari Kompas, Tempo, CNN Indonesia, DPR RI, &amp; KPU RI, mencocokkan tokoh, dan membuat usulan verifikasi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => runAction({ action: "seed_default_feeds" }, "5 sumber utama & feed default siap.")}
            className={buttonClass.outline}
          >
            <Rss className="h-3.5 w-3.5" />
            Siapkan 5 Feed Default
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => runAction({ action: "sync_all" }, "Sinkronisasi berita selesai")}
            className={buttonClass.primary}
          >
            <Play className="h-3.5 w-3.5" />
            {syncing ? "Menarik & Mengekstrak..." : "Jalankan Sinkronisasi Sekarang"}
          </button>
        </div>
      </div>

      {loading || !data ? (
        <div className="h-48 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <Card className="p-4">
              <p className="eyebrow text-ink-muted">Feed Aktif</p>
              <p className="mt-1 font-display text-3xl text-ink tabular-nums">{data.counts.feeds}</p>
            </Card>
            <Card className="p-4">
              <p className="eyebrow text-ink-muted">Artikel Tersimpan</p>
              <p className="mt-1 font-display text-3xl text-ink tabular-nums">{data.counts.articles}</p>
            </Card>
            <Card className="p-4">
              <p className="eyebrow text-ink-muted">Tokoh Terdeteksi</p>
              <p className="mt-1 font-display text-3xl text-ink tabular-nums">{data.counts.mentions}</p>
            </Card>
            <Card className="p-4">
              <p className="eyebrow text-ink-muted">Ekstraksi Selesai</p>
              <p className="mt-1 font-display text-3xl text-ink tabular-nums">{data.counts.extractions}</p>
            </Card>
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-ink">Daftar Feed Sumber ({data.feeds.length})</h4>
            {data.feeds.length === 0 ? (
              <Card className="p-6 text-xs text-ink-muted">
                Belum ada feed terdaftar. Klik <strong>Siapkan 5 Feed Default</strong> di atas untuk memulai.
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {data.feeds.map((f) => (
                  <Card key={f.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-ink">
                          {f.news_sources?.name || "Sumber"}
                        </span>
                        <StatusBadge tone={f.is_active ? "ok" : "muted"}>{f.feed_type}</StatusBadge>
                      </div>
                      <p className="truncate font-mono text-[11px] text-ink-muted">{f.feed_url}</p>
                      <p className="text-[11px] text-ink-soft">
                        {f.last_fetch_status || "Belum pernah diambil"}
                        {f.last_fetched_at && ` · ${new Date(f.last_fetched_at).toLocaleString("id-ID")}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === f.id || syncing}
                      onClick={() => runAction({ action: "fetch_feed", feed_id: f.id }, "Feed ditarik", f.id)}
                      className={buttonClass.outline}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${busyId === f.id ? "animate-spin" : ""}`} />
                      Fetch
                    </button>
                  </Card>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-ink">Artikel Berita Terbaru ({data.articles.length})</h4>
            {data.articles.length === 0 ? (
              <Card className="p-6 text-xs text-ink-muted">
                Belum ada artikel yang diambil. Jalankan sinkronisasi untuk menarik berita terbaru.
              </Card>
            ) : (
              <Card className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                      <th className="p-3.5">Judul & Sumber</th>
                      <th className="p-3.5">Tokoh Cocok</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.articles.map((a) => (
                      <tr key={a.id}>
                        <td className="p-3.5 max-w-md">
                          <p className="text-[11px] font-semibold text-sage">
                            {a.news_sources?.name || "Portal"}
                          </p>
                          <a
                            href={a.url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-ink hover:text-sage inline-flex items-center gap-1"
                          >
                            <span className="line-clamp-2">{a.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </td>
                        <td className="p-3.5">
                          {a.article_mentions && a.article_mentions.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {a.article_mentions.map((m) => (
                                <StatusBadge key={m.id} tone="accent">
                                  {m.persons?.full_name || m.mentioned_name} (
                                  {Math.round((m.match_confidence ?? 0) * 100)}%)
                                </StatusBadge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-ink-muted">Tidak ada kecocokan</span>
                          )}
                        </td>
                        <td className="p-3.5">
                          <StatusBadge
                            tone={
                              a.processing_status === "processed"
                                ? "ok"
                                : a.processing_status === "failed"
                                  ? "bad"
                                  : "warn"
                            }
                          >
                            {a.processing_status}
                          </StatusBadge>
                        </td>
                        <td className="p-3.5 text-right">
                          <button
                            type="button"
                            disabled={busyId === a.id || syncing}
                            onClick={() =>
                              runAction(
                                { action: "extract_article", article_id: a.id },
                                "Ekstraksi artikel selesai.",
                                a.id,
                              )
                            }
                            className={buttonClass.outline}
                          >
                            <Cpu className="h-3.5 w-3.5" />
                            Ekstrak
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================
// FASE 7: VERIFICATION & PROPOSED UPDATES REVIEW QUEUE
// ============================================================
interface ProposalRow {
  id: string;
  person_id: string | null;
  update_type: string;
  target_table: string;
  target_id: string | null;
  operation: "insert" | "update" | "close_appointment";
  proposed_data: Record<string, unknown>;
  current_data: Record<string, unknown> | null;
  confidence: number | null;
  status: "pending" | "under_review" | "approved" | "rejected" | "applied";
  rejection_reason: string | null;
  created_at: string;
  persons?: { id: string; full_name: string; slug: string } | null;
  extraction_runs?: { model_name: string | null; processed_at: string } | null;
  proposed_update_sources?: {
    id: string;
    evidence_excerpt: string | null;
    news_articles?: {
      id: string;
      title: string;
      url: string;
      published_at: string | null;
      news_sources?: { name: string; publisher: string | null } | null;
    } | null;
  }[];
  verification_reviews?: {
    id: string;
    decision: string;
    notes: string | null;
    reviewed_at: string;
  }[];
}

export function ProposalsReviewPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [statusFilter, setStatusFilter] = useState<string>("pending");
  const [rows, setRows] = useState<ProposalRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [rejectTarget, setRejectTarget] = useState<ProposalRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [flagTarget, setFlagTarget] = useState<{
    proposal: ProposalRow;
    decision: "needs_more_evidence" | "request_revision";
  } | null>(null);
  const [flagNote, setFlagNote] = useState("");
  const [editTarget, setEditTarget] = useState<ProposalRow | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status: statusFilter,
        page: String(page),
        limit: "15",
      });
      const res = await apiJson<{
        ok: true;
        data: ProposalRow[];
        meta: { total: number; totalPages: number };
      }>(`/api/admin/proposals?${qs.toString()}`);
      setRows(res.data);
      setTotal(res.meta?.total ?? res.data.length);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat antrean verifikasi.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, onNotify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const submitReview = async (
    proposalId: string,
    payload: {
      decision: "approved" | "rejected" | "needs_more_evidence" | "request_revision";
      notes?: string;
      edited_data?: Record<string, unknown>;
    },
    successMsg: string,
  ) => {
    setBusy(true);
    try {
      await apiJson(`/api/admin/proposals/${proposalId}/review`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      onNotify(successMsg);
      setRejectTarget(null);
      setRejectReason("");
      setFlagTarget(null);
      setFlagNote("");
      setEditTarget(null);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memproses verifikasi.");
    } finally {
      setBusy(false);
    }
  };

  const openApproveModal = (p: ProposalRow) => {
    setEditTarget(p);
    const d = p.proposed_data ?? {};
    setEditTitle(String(d.title ?? d.stance ?? d.label ?? d.appointment_status ?? ""));
    setEditDesc(String(d.description ?? d.value ?? d.notes ?? ""));
    setEditNotes("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-xl text-ink flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-sage" />
            Antrean Verifikasi &amp; Pembaruan ({total})
          </h3>
          <p className="text-xs text-ink-muted">
            Tinjau diff data sebelum/sesudah dan sumber berita sebelum menerapkan perubahan ke profil publik.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "pending", label: "Pending" },
            { id: "under_review", label: "Ditinjau" },
            { id: "applied", label: "Diterapkan" },
            { id: "rejected", label: "Ditolak" },
            { id: "all", label: "Semua" },
          ].map((f) => (
            <Chip
              key={f.id}
              active={statusFilter === f.id}
              onClick={() => {
                setPage(1);
                setStatusFilter(f.id);
              }}
            >
              {f.label}
            </Chip>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : rows.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Clock className="mx-auto h-7 w-7 text-ink-muted" />
          <p className="text-sm font-semibold text-ink">Tidak ada usulan pada status &ldquo;{statusFilter}&rdquo;</p>
          <p className="text-xs text-ink-muted">
            Jalankan sinkronisasi pada tab <strong>Pipeline Berita</strong> untuk mengekstrak usulan baru dari berita terbaru.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {rows.map((p) => {
            const confPct = p.confidence != null ? Math.round(p.confidence * 100) : null;
            const canAct = p.status === "pending" || p.status === "under_review";
            return (
              <Card key={p.id} className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-base text-ink">
                        {p.persons?.full_name || "Tokoh tidak tertaut"}
                      </span>
                      <StatusBadge tone="accent">
                        {p.update_type} · {p.operation}
                      </StatusBadge>
                      <StatusBadge
                        tone={
                          p.status === "applied" || p.status === "approved"
                            ? "ok"
                            : p.status === "rejected"
                              ? "bad"
                              : "warn"
                        }
                      >
                        {p.status}
                      </StatusBadge>
                      {confPct !== null && (
                        <StatusBadge tone={confPct >= 80 ? "ok" : "muted"}>
                          Confidence {confPct}%
                        </StatusBadge>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-muted">
                      Target: <code className="font-mono">{p.target_table}</code> · Model:{" "}
                      <code className="font-mono">{p.extraction_runs?.model_name || "manual"}</code> ·{" "}
                      {new Date(p.created_at).toLocaleString("id-ID")}
                    </p>
                  </div>

                  {p.persons?.slug && (
                    <a
                      href={`/kandidat/${p.persons.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sage hover:underline"
                    >
                      Lihat Profil
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {/* BEFORE / AFTER DIFF */}
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-line bg-cream/60 p-3.5 space-y-1.5">
                    <p className="eyebrow text-ink-muted">Sebelum (Data Saat Ini)</p>
                    {p.current_data ? (
                      <pre className="max-h-40 overflow-auto text-[11px] font-mono text-ink-soft whitespace-pre-wrap">
                        {JSON.stringify(p.current_data, null, 2)}
                      </pre>
                    ) : (
                      <p className="text-xs italic text-ink-muted">
                        Penambahan record baru (belum ada di tabel {p.target_table}).
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl border border-sage/30 bg-gold-50/40 p-3.5 space-y-1.5">
                    <p className="eyebrow text-sage">Sesudah (Usulan Perubahan)</p>
                    <pre className="max-h-40 overflow-auto text-[11px] font-mono text-ink whitespace-pre-wrap">
                      {JSON.stringify(p.proposed_data, null, 2)}
                    </pre>
                  </div>
                </div>

                {/* SUMBER BERITA PENDUKUNG */}
                {p.proposed_update_sources && p.proposed_update_sources.length > 0 && (
                  <div className="space-y-2 rounded-xl border border-line bg-white p-3.5">
                    <p className="eyebrow text-ink-muted">Sumber Berita Pendukung</p>
                    {p.proposed_update_sources.map((s) => (
                      <div key={s.id} className="space-y-1 text-xs">
                        {s.news_articles && (
                          <a
                            href={s.news_articles.url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-ink hover:text-sage inline-flex items-center gap-1"
                          >
                            {s.news_articles.news_sources?.name && (
                              <span className="text-sage">[{s.news_articles.news_sources.name}]</span>
                            )}
                            {s.news_articles.title}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        )}
                        {s.evidence_excerpt && (
                          <p className="text-ink-soft italic">&ldquo;{s.evidence_excerpt}&rdquo;</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {p.rejection_reason && (
                  <p className="rounded-xl border border-rejected/30 bg-rejected/10 px-3.5 py-2 text-xs text-rejected">
                    <strong>Alasan / Catatan Penolakan:</strong> {p.rejection_reason}
                  </p>
                )}

                {p.verification_reviews && p.verification_reviews.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-line bg-cream/40 p-3.5">
                    <p className="eyebrow text-ink-muted">
                      Riwayat Keputusan ({p.verification_reviews.length})
                    </p>
                    <ul className="space-y-1.5 text-xs">
                      {p.verification_reviews.map((rev) => (
                        <li key={rev.id} className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-ink">
                            <StatusBadge
                              tone={
                                rev.decision === "approved"
                                  ? "ok"
                                  : rev.decision === "rejected"
                                    ? "bad"
                                    : "warn"
                              }
                            >
                              {rev.decision}
                            </StatusBadge>{" "}
                            <span className="text-ink-soft">
                              {rev.notes || "Tanpa catatan tambahan"}
                            </span>
                          </span>
                          <span className="font-mono text-[11px] text-ink-muted">
                            {new Date(rev.reviewed_at).toLocaleString("id-ID")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {canAct && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openApproveModal(p)}
                      className={buttonClass.accent}
                    >
                      <Check className="h-4 w-4" />
                      Setujui &amp; Terapkan
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setFlagTarget({ proposal: p, decision: "needs_more_evidence" });
                        setFlagNote("Perlu sumber tambahan untuk konfirmasi fakta.");
                      }}
                      className={buttonClass.outline}
                    >
                      Minta Bukti Tambahan
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setFlagTarget({ proposal: p, decision: "request_revision" });
                        setFlagNote("Perlu perbaikan redaksi/klasifikasi data.");
                      }}
                      className={buttonClass.outline}
                    >
                      Minta Revisi
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRejectTarget(p);
                        setRejectReason("");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rejected/40 bg-white px-4 py-2 text-[13px] font-semibold text-rejected hover:bg-rejected/10"
                    >
                      <X className="h-4 w-4" />
                      Tolak
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />

      {/* Modal Approve & Opsional Edit Sebelum Apply */}
      <AdminModal
        open={Boolean(editTarget)}
        title={`Setujui & Terapkan — ${editTarget?.persons?.full_name || ""}`}
        onClose={() => setEditTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editTarget) return;
            const edited: Record<string, unknown> = {};
            if (editTarget.target_table === "track_records" || editTarget.target_table === "promise_evidences") {
              if (editTitle.trim()) edited.title = editTitle.trim();
              if (editDesc.trim()) edited.description = editDesc.trim();
            } else if (editTarget.target_table === "performance_metrics") {
              if (editTitle.trim()) edited.label = editTitle.trim();
              if (editDesc.trim()) edited.value = editDesc.trim();
            } else if (editTarget.target_table === "issue_stances") {
              if (editTitle.trim()) edited.stance = editTitle.trim();
              if (editDesc.trim()) edited.description = editDesc.trim();
            } else if (editTarget.target_table === "appointments") {
              if (editTitle.trim()) edited.appointment_status = editTitle.trim();
              if (editDesc.trim()) edited.notes = editDesc.trim();
            }
            submitReview(
              editTarget.id,
              { decision: "approved", notes: editNotes, edited_data: edited },
              "Usulan disetujui & diterapkan ke data publik.",
            );
          }}
          className="space-y-4"
        >
          {(editTarget?.target_table === "track_records" ||
            editTarget?.target_table === "promise_evidences" ||
            editTarget?.target_table === "performance_metrics" ||
            editTarget?.target_table === "issue_stances" ||
            editTarget?.target_table === "appointments") && (
            <>
              <Field
                label={
                  editTarget.target_table === "performance_metrics"
                    ? "Label Metrik"
                    : editTarget.target_table === "issue_stances"
                      ? "Posisi / Sikap Isu"
                      : editTarget.target_table === "appointments"
                        ? "Status Jabatan"
                        : "Judul (dapat dirapikan sebelum terbit)"
                }
              >
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field
                label={
                  editTarget.target_table === "performance_metrics"
                    ? "Nilai Metrik"
                    : editTarget.target_table === "appointments"
                      ? "Catatan Jabatan"
                      : "Deskripsi"
                }
              >
                <textarea
                  rows={4}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className={textareaClass}
                />
              </Field>
            </>
          )}
          <Field label="Catatan Verifikator (opsional)">
            <input
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className={inputClass}
              placeholder="Mis. Sumber media terkonfirmasi sesuai rilis resmi"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditTarget(null)} className={buttonClass.outline}>
              Batal
            </button>
            <button type="submit" disabled={busy} className={buttonClass.accent}>
              {busy ? "Menerapkan..." : "Setujui & Terbitkan"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Modal Minta Bukti / Minta Revisi */}
      <AdminModal
        open={Boolean(flagTarget)}
        title={
          flagTarget?.decision === "request_revision"
            ? "Minta Revisi Usulan"
            : "Minta Bukti Tambahan"
        }
        onClose={() => setFlagTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!flagTarget) return;
            submitReview(
              flagTarget.proposal.id,
              { decision: flagTarget.decision, notes: flagNote },
              flagTarget.decision === "request_revision"
                ? "Usulan ditandai butuh revisi dan dicatat di audit log."
                : "Ditandai perlu bukti tambahan dan dicatat di audit log.",
            );
          }}
          className="space-y-4"
        >
          <Field label="Catatan Verifikator" required>
            <textarea
              required
              rows={3}
              value={flagNote}
              onChange={(e) => setFlagNote(e.target.value)}
              className={textareaClass}
              placeholder="Tuliskan bukti tambahan atau bagian yang perlu direvisi..."
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFlagTarget(null)} className={buttonClass.outline}>
              Batal
            </button>
            <button type="submit" disabled={busy || !flagNote.trim()} className={buttonClass.primary}>
              {busy ? "Menyimpan..." : "Simpan Status Tinjauan"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Modal Tolak dengan Alasan Wajib */}
      <AdminModal
        open={Boolean(rejectTarget)}
        title="Tolak Usulan Perubahan"
        onClose={() => setRejectTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!rejectTarget) return;
            submitReview(
              rejectTarget.id,
              { decision: "rejected", notes: rejectReason },
              "Usulan ditolak.",
            );
          }}
          className="space-y-4"
        >
          <Field label="Alasan Penolakan" required>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className={textareaClass}
              placeholder="Jelaskan alasan penolakan (mis. salah identifikasi tokoh / sumber kurang kuat)..."
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectTarget(null)} className={buttonClass.outline}>
              Batal
            </button>
            <button
              type="submit"
              disabled={busy || !rejectReason.trim()}
              className="inline-flex items-center justify-center rounded-full bg-rejected px-5 py-2.5 text-[13.5px] font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Memproses..." : "Tolak Usulan"}
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}

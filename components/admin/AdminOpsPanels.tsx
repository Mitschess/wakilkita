"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  FileText,
  Globe,
  Plus,
  RefreshCw,
  Rss,
  Shield,
  Trash2,
  Users,
} from "lucide-react";
import { Card, CardTitle, Chip, Pagination, buttonClass } from "@/components/ui/kit";
import { AdminModal, ConfirmModal, Field, StatusBadge, apiJson, inputClass } from "./AdminShared";

export interface AdminStatsData {
  counts: {
    persons: number;
    personsFull: number;
    personsDirectory: number;
    parties: number;
    appointments: number;
    trackRecords: number;
    trackRecordsPublished: number;
    promises: number;
    issues: number;
    newsSources: number;
    sourceFeeds: number;
    newsArticles: number;
    pendingProposals: number;
    pendingReports: number;
    literacyArticles: number;
    glossaryTerms: number;
    auditLogs: number;
  };
  promiseByStatus: Record<string, number>;
  recentAudit: {
    id: string;
    actor_id: string | null;
    action: string;
    table_name: string;
    record_id: string | null;
    created_at: string;
  }[];
}

export function OverviewPanel({
  onJumpTab,
}: {
  onJumpTab: (tab: "persons" | "parties" | "records" | "issues" | "sources" | "users" | "audit" | "reviews" | "pipeline" | "elections" | "candidacies" | "positions" | "stances") => void;
}) {
  const [stats, setStats] = useState<AdminStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await apiJson<{ ok: true; data: AdminStatsData }>("/api/admin/stats");
      setStats(res.data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Gagal memuat statistik.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-[22px] border border-line bg-white" />
        ))}
      </div>
    );
  }

  if (err || !stats) {
    return (
      <Card className="p-6 text-sm text-rejected">
        {err || "Statistik tidak tersedia."}
      </Card>
    );
  }

  const c = stats.counts;
  const tiles = [
    { label: "Tokoh & Pejabat", value: c.persons.toLocaleString("id-ID"), sub: `${c.personsFull} profil lengkap · ${c.personsDirectory} direktori`, tab: "persons" as const },
    { label: "Partai Politik", value: c.parties, sub: `${c.appointments.toLocaleString("id-ID")} catatan jabatan`, tab: "parties" as const },
    { label: "Rekam Jejak & Janji", value: c.trackRecords + c.promises, sub: `${c.trackRecordsPublished}/${c.trackRecords} jejak terbit · ${c.promises} janji`, tab: "records" as const },
    { label: "Isu & Literasi", value: c.issues + c.literacyArticles, sub: `${c.issues} isu · ${c.literacyArticles} artikel · ${c.glossaryTerms} glosarium`, tab: "issues" as const },
    { label: "Sumber Berita", value: c.newsSources, sub: `${c.sourceFeeds} feed RSS/portal aktif`, tab: "sources" as const },
    { label: "Artikel Berita Masuk", value: c.newsArticles, sub: "Pipeline Berita (Fase 6)", tab: "sources" as const },
    { label: "Antrean Verifikasi", value: c.pendingProposals, sub: `${c.pendingReports} laporan warga tertunda`, tab: "audit" as const },
    { label: "Audit Log", value: c.auditLogs, sub: "Semua perubahan tercatat", tab: "audit" as const },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-ink-soft">
          Ringkasan langsung dari database Supabase WakilKita.
        </p>
        <button type="button" onClick={load} className={buttonClass.outline}>
          <RefreshCw className="h-3.5 w-3.5" />
          Segarkan
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <button
            key={t.label}
            type="button"
            onClick={() => onJumpTab(t.tab)}
            className="text-left rounded-[22px] border border-line bg-white p-5 transition-all hover:border-sage hover:shadow-soft"
          >
            <p className="eyebrow text-ink-muted">{t.label}</p>
            <p className="mt-2 font-display text-3xl font-medium tracking-tight text-ink tabular-nums">
              {t.value}
            </p>
            <p className="mt-1.5 text-xs text-ink-muted">{t.sub}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <CardTitle eyebrow="Promise Tracker">Status Janji Politik</CardTitle>
          {Object.keys(stats.promiseByStatus).length === 0 ? (
            <p className="text-xs text-ink-muted">Belum ada janji politik tercatat.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Object.entries(stats.promiseByStatus).map(([status, count]) => (
                <div key={status} className="rounded-xl border border-line bg-cream/60 p-3">
                  <p className="text-[11px] font-medium text-ink-muted">{status.replace(/_/g, " ")}</p>
                  <p className="mt-1 font-display text-2xl text-ink tabular-nums">{count}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-4">
          <CardTitle
            eyebrow="Aktivitas Terbaru"
            action={
              <button type="button" onClick={() => onJumpTab("audit")} className="text-xs font-semibold text-sage hover:underline">
                Lihat semua
              </button>
            }
          >
            Audit Log Terkini
          </CardTitle>
          {stats.recentAudit.length === 0 ? (
            <p className="text-xs text-ink-muted">Belum ada aktivitas edit admin yang tercatat.</p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.recentAudit.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <span className="font-semibold text-ink">{a.action}</span>{" "}
                    <span className="text-ink-muted">di</span>{" "}
                    <span className="font-mono text-sage">{a.table_name}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                    {new Date(a.created_at).toLocaleString("id-ID")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

interface NewsSourceRow {
  id: string;
  name: string;
  source_type: string;
  publisher: string | null;
  base_url: string | null;
  source_level: number | null;
  reliability_note: string | null;
  is_active: boolean;
  source_feeds?: {
    id: string;
    feed_url: string;
    feed_type: string;
    fetch_interval_minutes: number;
    is_active: boolean;
    last_fetched_at: string | null;
  }[];
}

export function NewsSourcesPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [items, setItems] = useState<NewsSourceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NewsSourceRow | null>(null);
  const [feedSourceId, setFeedSourceId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NewsSourceRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    name: "",
    publisher: "",
    source_type: "media",
    base_url: "",
    source_level: "4",
    reliability_note: "",
    is_active: true,
  });

  const [feedForm, setFeedForm] = useState({
    feed_url: "",
    feed_type: "rss",
    fetch_interval_minutes: "60",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ ok: true; data: NewsSourceRow[] }>("/api/admin/news-sources?limit=100");
      setItems(res.data);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat sumber berita.");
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

  const openNew = () => {
    setEditing(null);
    setForm({
      name: "",
      publisher: "",
      source_type: "media",
      base_url: "",
      source_level: "4",
      reliability_note: "",
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (row: NewsSourceRow) => {
    setEditing(row);
    setForm({
      name: row.name,
      publisher: row.publisher ?? "",
      source_type: row.source_type,
      base_url: row.base_url ?? "",
      source_level: String(row.source_level ?? 3),
      reliability_note: row.reliability_note ?? "",
      is_active: row.is_active,
    });
    setModalOpen(true);
  };

  const saveSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        ...form,
        source_level: Number(form.source_level) || 3,
      };
      if (editing) {
        await apiJson(`/api/admin/news-sources/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        onNotify("Sumber berita berhasil diperbarui.");
      } else {
        await apiJson("/api/admin/news-sources", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onNotify("Sumber berita baru berhasil ditambahkan.");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan sumber berita.");
    } finally {
      setBusy(false);
    }
  };

  const saveFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedSourceId) return;
    setBusy(true);
    try {
      await apiJson("/api/admin/news-sources", {
        method: "POST",
        body: JSON.stringify({
          kind: "feed",
          news_source_id: feedSourceId,
          feed_url: feedForm.feed_url,
          feed_type: feedForm.feed_type,
          fetch_interval_minutes: Number(feedForm.fetch_interval_minutes) || 60,
        }),
      });
      setFeedSourceId(null);
      setFeedForm({ feed_url: "", feed_type: "rss", fetch_interval_minutes: "60" });
      onNotify("Feed sumber berita ditambahkan (siap untuk Fase 6).");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menambah feed.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiJson(`/api/admin/news-sources/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      onNotify("Sumber berita dihapus.");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus sumber berita.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl text-ink">Sumber Berita & Feed Terpercaya</h3>
          <p className="text-xs text-ink-muted">
            Kelola lembaga resmi, media kredibel, dan feed RSS/portal untuk pipeline berita.
          </p>
        </div>
        <button type="button" onClick={openNew} className={buttonClass.primary}>
          <Plus className="h-4 w-4" />
          Tambah Sumber
        </button>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((src) => (
            <Card key={src.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 shrink-0 text-sage" />
                    <p className="truncate font-semibold text-ink">{src.name}</p>
                  </div>
                  {src.base_url && (
                    <a
                      href={src.base_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 block truncate text-xs text-ink-muted hover:text-sage"
                    >
                      {src.base_url}
                    </a>
                  )}
                </div>
                <StatusBadge tone={src.is_active ? "ok" : "muted"}>
                  {src.is_active ? "Aktif" : "Nonaktif"}
                </StatusBadge>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <Chip>{src.source_type}</Chip>
                <Chip>Level {src.source_level ?? "-"}</Chip>
                <Chip>
                  <Rss className="h-3 w-3" />
                  {src.source_feeds?.length ?? 0} feed
                </Chip>
              </div>

              {src.source_feeds && src.source_feeds.length > 0 && (
                <div className="space-y-1 rounded-xl border border-line bg-cream/60 p-2.5 text-[11px]">
                  {src.source_feeds.map((f) => (
                    <div key={f.id} className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-ink-soft">{f.feed_url}</span>
                      <span className="shrink-0 uppercase text-ink-muted">{f.feed_type}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" onClick={() => openEdit(src)} className={buttonClass.outline}>
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={() => setFeedSourceId(src.id)}
                  className={buttonClass.ghost}
                >
                  + Feed RSS/Portal
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(src)}
                  className="ml-auto inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-rejected hover:bg-rejected/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <AdminModal
        open={modalOpen}
        title={editing ? "Ubah Sumber Berita" : "Tambah Sumber Berita"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={saveSource} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama Sumber" required>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputClass}
                placeholder="Kompas.com / KPU RI"
              />
            </Field>
            <Field label="Penerbit">
              <input
                value={form.publisher}
                onChange={(e) => setForm({ ...form, publisher: e.target.value })}
                className={inputClass}
                placeholder="PT Kompas Cyber Media"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Tipe Sumber" required>
              <select
                value={form.source_type}
                onChange={(e) => setForm({ ...form, source_type: e.target.value })}
                className={inputClass}
              >
                <option value="media">media</option>
                <option value="government">government</option>
                <option value="state_institution">state_institution</option>
                <option value="public_document">public_document</option>
                <option value="civil_society">civil_society</option>
                <option value="other">other</option>
              </select>
            </Field>
            <Field label="Level Kredibilitas (1–5)">
              <input
                type="number"
                min={1}
                max={5}
                value={form.source_level}
                onChange={(e) => setForm({ ...form, source_level: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Status">
              <label className="flex h-10 items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                />
                Sumber Aktif
              </label>
            </Field>
          </div>
          <Field label="Base URL">
            <input
              type="url"
              value={form.base_url}
              onChange={(e) => setForm({ ...form, base_url: e.target.value })}
              className={inputClass}
              placeholder="https://www.kompas.com"
            />
          </Field>
          <Field label="Catatan Kredibilitas">
            <input
              value={form.reliability_note}
              onChange={(e) => setForm({ ...form, reliability_note: e.target.value })}
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={buttonClass.outline}>
              Batal
            </button>
            <button type="submit" disabled={busy} className={buttonClass.primary}>
              {busy ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminModal
        open={Boolean(feedSourceId)}
        title="Tambah Feed Ingestion"
        onClose={() => setFeedSourceId(null)}
      >
        <form onSubmit={saveFeed} className="space-y-4">
          <Field label="Feed URL" required>
            <input
              required
              type="url"
              value={feedForm.feed_url}
              onChange={(e) => setFeedForm({ ...feedForm, feed_url: e.target.value })}
              className={inputClass}
              placeholder="https://indeks.kompas.com/rss/..."
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipe Feed">
              <select
                value={feedForm.feed_type}
                onChange={(e) => setFeedForm({ ...feedForm, feed_type: e.target.value })}
                className={inputClass}
              >
                <option value="rss">rss</option>
                <option value="official_portal">official_portal</option>
                <option value="api">api</option>
                <option value="web">web</option>
              </select>
            </Field>
            <Field label="Interval Fetch (menit)">
              <input
                type="number"
                min={5}
                value={feedForm.fetch_interval_minutes}
                onChange={(e) => setFeedForm({ ...feedForm, fetch_interval_minutes: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFeedSourceId(null)} className={buttonClass.outline}>
              Batal
            </button>
            <button type="submit" disabled={busy} className={buttonClass.primary}>
              {busy ? "Menyimpan..." : "Tambah Feed"}
            </button>
          </div>
        </form>
      </AdminModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Sumber Berita?"
        description={`Sumber "${deleteTarget?.name}" beserta feed-nya akan dihapus permanen.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

interface UserRow {
  id: string;
  email: string | null;
  display_name: string | null;
  roles: string[];
  created_at: string;
}

export function UsersPanel({
  currentUserId,
  isAdmin,
  onNotify,
}: {
  currentUserId: string;
  isAdmin: boolean;
  onNotify: (msg: string) => void;
}) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiJson<{ ok: true; data: UserRow[] }>("/api/admin/users");
      setUsers(res.data);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat daftar pengguna.");
    } finally {
      setLoading(false);
    }
  }, [isAdmin, onNotify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  if (!isAdmin) {
    return (
      <Card className="p-6 space-y-2">
        <div className="flex items-center gap-2 text-ink font-semibold">
          <Shield className="h-4 w-4 text-sage" />
          Khusus Administrator
        </div>
        <p className="text-xs text-ink-muted">
          Manajemen pengguna dan pemberian role hanya tersedia untuk akun dengan role <code className="font-mono">admin</code>.
        </p>
      </Card>
    );
  }

  const toggleRole = async (userId: string, role: "verifier" | "admin", hasRole: boolean) => {
    setBusyId(`${userId}:${role}`);
    try {
      await apiJson("/api/admin/users", {
        method: "PATCH",
        body: JSON.stringify({
          user_id: userId,
          role,
          action: hasRole ? "revoke" : "grant",
        }),
      });
      onNotify(`Role ${role} berhasil ${hasRole ? "dicabut" : "diberikan"}.`);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal mengubah role.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-xl text-ink flex items-center gap-2">
            <Users className="h-5 w-5 text-sage" />
            Pengguna & Role Akses
          </h3>
          <p className="text-xs text-ink-muted">Kelola hak akses admin dan verifier platform.</p>
        </div>
        <button type="button" onClick={load} className={buttonClass.outline}>
          <RefreshCw className="h-3.5 w-3.5" />
          Segarkan
        </button>
      </div>

      {loading ? (
        <div className="h-36 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-4">Pengguna</th>
                <th className="p-4">Role Aktif</th>
                <th className="p-4">Kelola Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {users.map((u) => {
                const isAd = u.roles.includes("admin");
                const isVer = u.roles.includes("verifier");
                return (
                  <tr key={u.id}>
                    <td className="p-4">
                      <p className="font-semibold text-ink">{u.display_name || "Tanpa nama"}</p>
                      <p className="text-ink-muted">{u.email}</p>
                    </td>
                    <td className="p-4">
                      <div className="flex flex-wrap gap-1.5">
                        {u.roles.map((r) => (
                          <StatusBadge key={r} tone={r === "admin" ? "accent" : r === "verifier" ? "ok" : "muted"}>
                            {r}
                          </StatusBadge>
                        ))}
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyId === `${u.id}:verifier`}
                          onClick={() => toggleRole(u.id, "verifier", isVer)}
                          className={buttonClass.outline}
                        >
                          {isVer ? "Cabut Verifier" : "+ Verifier"}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `${u.id}:admin` || (u.id === currentUserId && isAd)}
                          onClick={() => toggleRole(u.id, "admin", isAd)}
                          className={buttonClass.outline}
                        >
                          {isAd ? (u.id === currentUserId ? "Admin (Anda)" : "Cabut Admin") : "+ Admin"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

interface AuditRow {
  id: string;
  actor_id: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  old_data: unknown;
  new_data: unknown;
  created_at: string;
}

export function AuditLogPanel() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [tableFilter, setTableFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "20" });
      if (tableFilter) qs.set("table_name", tableFilter);
      const res = await apiJson<{ ok: true; data: AuditRow[]; meta: { totalPages: number } }>(
        `/api/admin/audit-logs?${qs.toString()}`,
      );
      setRows(res.data);
      setTotalPages(res.meta?.totalPages ?? 1);
    } finally {
      setLoading(false);
    }
  }, [page, tableFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl text-ink flex items-center gap-2">
            <FileText className="h-5 w-5 text-sage" />
            Audit Log Perubahan Data
          </h3>
          <p className="text-xs text-ink-muted">Jejak setiap operasi create, update, delete, dan perubahan role.</p>
        </div>
        <select
          value={tableFilter}
          onChange={(e) => {
            setPage(1);
            setTableFilter(e.target.value);
          }}
          className="h-10 rounded-full border border-line bg-white px-4 text-xs font-medium text-ink"
        >
          <option value="">Semua tabel</option>
          <option value="persons">persons</option>
          <option value="parties">parties</option>
          <option value="track_records">track_records</option>
          <option value="promises">promises</option>
          <option value="issues">issues</option>
          <option value="news_sources">news_sources</option>
          <option value="literacy_articles">literacy_articles</option>
          <option value="user_roles">user_roles</option>
        </select>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : rows.length === 0 ? (
        <Card className="p-8 text-center text-xs text-ink-muted">
          Belum ada catatan audit log yang sesuai filter.
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-3.5">Waktu</th>
                <th className="p-3.5">Aksi</th>
                <th className="p-3.5">Tabel</th>
                <th className="p-3.5">ID Record</th>
                <th className="p-3.5">Ringkasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="p-3.5 whitespace-nowrap font-mono text-[11px] text-ink-muted">
                    {new Date(r.created_at).toLocaleString("id-ID")}
                  </td>
                  <td className="p-3.5">
                    <StatusBadge
                      tone={
                        r.action.includes("delete") || r.action.includes("revoke")
                          ? "bad"
                          : r.action.includes("create") || r.action.includes("grant")
                            ? "ok"
                            : "accent"
                      }
                    >
                      {r.action}
                    </StatusBadge>
                  </td>
                  <td className="p-3.5 font-mono text-ink">{r.table_name}</td>
                  <td className="p-3.5 font-mono text-[11px] text-ink-muted">
                    {r.record_id ? `${r.record_id.slice(0, 8)}…` : "-"}
                  </td>
                  <td className="p-3.5 max-w-xs truncate text-ink-soft">
                    {r.new_data ? JSON.stringify(r.new_data).slice(0, 120) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}

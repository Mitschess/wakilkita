"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookOpen, Edit3, Plus, Trash2 } from "lucide-react";
import { Card, Chip, Pagination, SearchField, buttonClass } from "@/components/ui/kit";
import {
  AdminModal,
  ConfirmModal,
  Field,
  StatusBadge,
  apiJson,
  inputClass,
  textareaClass,
} from "./AdminShared";

// ============================================================
// 1. TOK0H / PEJABAT (persons)
// ============================================================
interface PersonRow {
  id: string;
  full_name: string;
  slug: string;
  photo_url: string | null;
  biography: string | null;
  profile_depth: "full" | "directory";
  is_published: boolean;
  education?: string[];
  occupation?: string[];
  organizations?: string[];
}

export function PersonsPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [rows, setRows] = useState<PersonRow[]>([]);
  const [q, setQ] = useState("");
  const [depth, setDepth] = useState<"all" | "full" | "directory">("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PersonRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PersonRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    full_name: "",
    slug: "",
    photo_url: "",
    biography: "",
    profile_depth: "full" as "full" | "directory",
    is_published: true,
    education: "",
    occupation: "",
    organizations: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "15" });
      if (q.trim()) qs.set("q", q.trim());
      if (depth !== "all") qs.set("profile_depth", depth);
      const res = await apiJson<{
        ok: true;
        data: PersonRow[];
        meta: { total: number; totalPages: number };
      }>(`/api/persons?${qs.toString()}`);
      setRows(res.data);
      setTotal(res.meta?.total ?? res.data.length);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat data tokoh.");
    } finally {
      setLoading(false);
    }
  }, [page, q, depth, onNotify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setForm({
      full_name: "",
      slug: "",
      photo_url: "",
      biography: "",
      profile_depth: "full",
      is_published: true,
      education: "",
      occupation: "",
      organizations: "",
    });
    setModalOpen(true);
  };

  const openEdit = (p: PersonRow) => {
    setEditing(p);
    setForm({
      full_name: p.full_name,
      slug: p.slug,
      photo_url: p.photo_url ?? "",
      biography: p.biography ?? "",
      profile_depth: p.profile_depth,
      is_published: p.is_published,
      education: (p.education ?? []).join(", "),
      occupation: (p.occupation ?? []).join(", "),
      organizations: (p.organizations ?? []).join(", "),
    });
    setModalOpen(true);
  };

  const splitCsv = (v: string) =>
    v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        full_name: form.full_name,
        ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
        photo_url: form.photo_url.trim() || null,
        biography: form.biography.trim() || null,
        profile_depth: form.profile_depth,
        is_published: form.is_published,
        education: splitCsv(form.education),
        occupation: splitCsv(form.occupation),
        organizations: splitCsv(form.organizations),
      };
      if (editing) {
        await apiJson(`/api/persons/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        onNotify("Profil tokoh diperbarui.");
      } else {
        await apiJson("/api/persons", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onNotify("Tokoh baru ditambahkan.");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan tokoh.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiJson(`/api/persons/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      onNotify("Tokoh dihapus.");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus tokoh.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <SearchField
            value={q}
            onChange={(val) => {
              setPage(1);
              setQ(val);
            }}
            placeholder="Cari nama atau slug tokoh..."
            className="w-full sm:w-72"
          />
          {(["all", "full", "directory"] as const).map((d) => (
            <Chip
              key={d}
              active={depth === d}
              onClick={() => {
                setPage(1);
                setDepth(d);
              }}
            >
              {d === "all" ? `Semua (${total})` : d === "full" ? "Profil Lengkap" : "Direktori"}
            </Chip>
          ))}
        </div>
        <button type="button" onClick={openNew} className={buttonClass.primary}>
          <Plus className="h-4 w-4" />
          Tambah Tokoh
        </button>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-3.5">Nama</th>
                <th className="p-3.5">Kedalaman</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="p-3.5">
                    <p className="font-semibold text-ink">{p.full_name}</p>
                    <p className="font-mono text-[11px] text-ink-muted">/{p.slug}</p>
                  </td>
                  <td className="p-3.5">
                    <StatusBadge tone={p.profile_depth === "full" ? "accent" : "muted"}>
                      {p.profile_depth}
                    </StatusBadge>
                  </td>
                  <td className="p-3.5">
                    <StatusBadge tone={p.is_published ? "ok" : "warn"}>
                      {p.is_published ? "Terbit" : "Draft"}
                    </StatusBadge>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={() => openEdit(p)} className={buttonClass.outline}>
                        <Edit3 className="h-3.5 w-3.5" />
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold text-rejected hover:bg-rejected/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />

      <AdminModal
        open={modalOpen}
        title={editing ? `Ubah: ${editing.full_name}` : "Tambah Tokoh Baru"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama Lengkap" required>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Slug URL" hint="Kosongkan untuk generate otomatis">
              <input
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Tipe Profil">
              <select
                value={form.profile_depth}
                onChange={(e) =>
                  setForm({ ...form, profile_depth: e.target.value as "full" | "directory" })
                }
                className={inputClass}
              >
                <option value="full">full</option>
                <option value="directory">directory</option>
              </select>
            </Field>
            <Field label="Status Publikasi">
              <label className="flex h-10 items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={form.is_published}
                  onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
                />
                Terbitkan ke publik
              </label>
            </Field>
            <Field label="URL Foto">
              <input
                value={form.photo_url}
                onChange={(e) => setForm({ ...form, photo_url: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Biografi Singkat">
            <textarea
              rows={3}
              value={form.biography}
              onChange={(e) => setForm({ ...form, biography: e.target.value })}
              className={textareaClass}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Pendidikan" hint="Pisahkan dengan koma">
              <input
                value={form.education}
                onChange={(e) => setForm({ ...form, education: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Pekerjaan" hint="Pisahkan dengan koma">
              <input
                value={form.occupation}
                onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Organisasi" hint="Pisahkan dengan koma">
              <input
                value={form.organizations}
                onChange={(e) => setForm({ ...form, organizations: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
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

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Tokoh?"
        description={`"${deleteTarget?.full_name}" akan dihapus permanen. Pastikan tidak ada relasi jabatan/pencalonan yang masih bergantung.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ============================================================
// 2. PARTAI POLITIK (parties)
// ============================================================
interface PartyRow {
  id: string;
  name: string;
  short_name: string | null;
  slug: string | null;
  color: string | null;
  chairman: string | null;
  founded_year: number | null;
  dpr_seats_2024: number | null;
  description: string | null;
  vision: string | null;
}

export function PartiesPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [rows, setRows] = useState<PartyRow[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PartyRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PartyRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    name: "",
    short_name: "",
    color: "#1B2A41",
    chairman: "",
    founded_year: "",
    dpr_seats_2024: "",
    vision: "",
    description: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: "50" });
      if (q.trim()) qs.set("q", q.trim());
      const res = await apiJson<{ ok: true; data: PartyRow[] }>(`/api/parties?${qs.toString()}`);
      setRows(res.data);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat partai.");
    } finally {
      setLoading(false);
    }
  }, [q, onNotify]);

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
      short_name: "",
      color: "#1B2A41",
      chairman: "",
      founded_year: "",
      dpr_seats_2024: "",
      vision: "",
      description: "",
    });
    setModalOpen(true);
  };

  const openEdit = (p: PartyRow) => {
    setEditing(p);
    setForm({
      name: p.name,
      short_name: p.short_name ?? "",
      color: p.color ?? "#1B2A41",
      chairman: p.chairman ?? "",
      founded_year: p.founded_year ? String(p.founded_year) : "",
      dpr_seats_2024: p.dpr_seats_2024 != null ? String(p.dpr_seats_2024) : "",
      vision: p.vision ?? "",
      description: p.description ?? "",
    });
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: form.name,
        short_name: form.short_name || form.name,
        color: form.color || null,
        chairman: form.chairman || null,
        founded_year: form.founded_year ? Number(form.founded_year) : null,
        dpr_seats_2024: form.dpr_seats_2024 !== "" ? Number(form.dpr_seats_2024) : null,
        vision: form.vision || null,
        description: form.description || null,
      };
      if (editing) {
        await apiJson(`/api/parties/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        onNotify("Data partai diperbarui.");
      } else {
        await apiJson("/api/parties", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onNotify("Partai baru ditambahkan.");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan partai.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiJson(`/api/parties/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      onNotify("Partai dihapus.");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus partai.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchField
          value={q}
          onChange={setQ}
          placeholder="Cari nama partai atau ketua umum..."
          className="w-full sm:w-80"
        />
        <button type="button" onClick={openNew} className={buttonClass.primary}>
          <Plus className="h-4 w-4" />
          Tambah Partai
        </button>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-3.5">Partai</th>
                <th className="p-3.5">Ketua Umum</th>
                <th className="p-3.5">Berdiri</th>
                <th className="p-3.5">Kursi DPR 2024</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="p-3.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-line"
                        style={{ backgroundColor: p.color || "#5F5D57" }}
                      />
                      <div>
                        <p className="font-semibold text-ink">{p.short_name || p.name}</p>
                        <p className="text-[11px] text-ink-muted">{p.name}</p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5 text-ink-soft">{p.chairman || "-"}</td>
                  <td className="p-3.5 font-mono text-ink-muted">{p.founded_year ?? "-"}</td>
                  <td className="p-3.5 font-mono text-ink">{p.dpr_seats_2024 ?? 0}</td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={() => openEdit(p)} className={buttonClass.outline}>
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold text-rejected hover:bg-rejected/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <AdminModal
        open={modalOpen}
        title={editing ? `Ubah Partai: ${editing.short_name || editing.name}` : "Tambah Partai"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama Resmi" required>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Singkatan" required>
              <input
                required
                value={form.short_name}
                onChange={(e) => setForm({ ...form, short_name: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Ketua Umum">
              <input
                value={form.chairman}
                onChange={(e) => setForm({ ...form, chairman: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Tahun Berdiri">
              <input
                type="number"
                value={form.founded_year}
                onChange={(e) => setForm({ ...form, founded_year: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Kursi DPR 2024">
              <input
                type="number"
                min={0}
                value={form.dpr_seats_2024}
                onChange={(e) => setForm({ ...form, dpr_seats_2024: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Warna Identitas">
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                className="h-10 w-full rounded-xl border border-line bg-cream p-1"
              />
            </Field>
          </div>
          <Field label="Visi">
            <textarea
              rows={2}
              value={form.vision}
              onChange={(e) => setForm({ ...form, vision: e.target.value })}
              className={textareaClass}
            />
          </Field>
          <Field label="Deskripsi">
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={textareaClass}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className={buttonClass.outline}>
              Batal
            </button>
            <button type="submit" disabled={busy} className={buttonClass.primary}>
              {busy ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </AdminModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Partai?"
        description={`"${deleteTarget?.name}" akan dihapus permanen.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ============================================================
// 3. REKAM JEJAK & JANJI POLITIK
// ============================================================
interface TrackRecordRow {
  id: string;
  person_id: string;
  title: string;
  description: string;
  category: string;
  entry_kind: "claim" | "timeline";
  verification_status: string;
  is_published: boolean;
  persons?: { full_name: string } | null;
}

interface PromiseEvidenceRow {
  id: string;
  promise_id: string;
  title: string;
  description: string | null;
  evidence_date: string | null;
  verification_status: string;
  promise_evidence_sources?: { id: string; source_url: string | null; source_title: string | null }[];
}

interface PromiseRow {
  id: string;
  person_id: string;
  title: string;
  description: string;
  sector: string | null;
  status: string;
  is_published: boolean;
  persons?: { full_name: string } | null;
  promise_evidences?: PromiseEvidenceRow[];
}

export function RecordsPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [subTab, setSubTab] = useState<"track" | "promises">("track");
  const [tracks, setTracks] = useState<TrackRecordRow[]>([]);
  const [promises, setPromises] = useState<PromiseRow[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleteInfo, setDeleteInfo] = useState<{ kind: "track" | "promise"; id: string; title: string } | null>(null);
  const [pendingPatch, setPendingPatch] = useState<{
    kind: "track" | "promise";
    id: string;
    label: string;
    patch: Record<string, unknown>;
  } | null>(null);
  const [evidencePromise, setEvidencePromise] = useState<PromiseRow | null>(null);
  const [evidences, setEvidences] = useState<PromiseEvidenceRow[]>([]);
  const [evForm, setEvForm] = useState({
    title: "",
    description: "",
    evidence_date: "",
    verification_status: "verified",
    source_url: "",
  });
  const [deleteEvTarget, setDeleteEvTarget] = useState<PromiseEvidenceRow | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: "50" });
      if (q.trim()) qs.set("q", q.trim());
      if (subTab === "track") {
        const res = await apiJson<{ ok: true; data: TrackRecordRow[] }>(`/api/track-records?${qs.toString()}`);
        setTracks(res.data);
      } else {
        const res = await apiJson<{ ok: true; data: PromiseRow[] }>(`/api/promises?${qs.toString()}`);
        setPromises(res.data);
      }
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, [subTab, q, onNotify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const confirmPendingPatch = async () => {
    if (!pendingPatch) return;
    setBusy(true);
    try {
      const url =
        pendingPatch.kind === "track"
          ? `/api/track-records/${pendingPatch.id}`
          : `/api/promises/${pendingPatch.id}`;
      await apiJson(url, {
        method: "PATCH",
        body: JSON.stringify(pendingPatch.patch),
      });
      onNotify(
        pendingPatch.kind === "track"
          ? "Status rekam jejak diperbarui."
          : "Status janji politik diperbarui.",
      );
      setPendingPatch(null);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memperbarui data.");
    } finally {
      setBusy(false);
    }
  };

  const openEvidenceModal = async (p: PromiseRow) => {
    setEvidencePromise(p);
    try {
      const res = await apiJson<{ ok: true; data: PromiseEvidenceRow[] }>(
        `/api/promises/${p.id}/evidences`,
      );
      setEvidences(res.data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memuat bukti realisasi.");
    }
  };

  const addEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidencePromise || !evForm.title.trim()) return;
    setBusy(true);
    try {
      await apiJson(`/api/promises/${evidencePromise.id}/evidences`, {
        method: "POST",
        body: JSON.stringify({
          title: evForm.title.trim(),
          description: evForm.description.trim() || null,
          evidence_date: evForm.evidence_date || null,
          verification_status: evForm.verification_status,
          source_url: evForm.source_url.trim() || undefined,
        }),
      });
      setEvForm({
        title: "",
        description: "",
        evidence_date: "",
        verification_status: "verified",
        source_url: "",
      });
      onNotify("Bukti realisasi ditambahkan.");
      await openEvidenceModal(evidencePromise);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menambah bukti.");
    } finally {
      setBusy(false);
    }
  };

  const updateEvidenceStatus = async (evId: string, verification_status: string) => {
    if (!evidencePromise) return;
    setBusy(true);
    try {
      await apiJson(`/api/promises/${evidencePromise.id}/evidences/${evId}`, {
        method: "PATCH",
        body: JSON.stringify({ verification_status }),
      });
      onNotify("Status verifikasi bukti diperbarui.");
      await openEvidenceModal(evidencePromise);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memperbarui bukti.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteEvidence = async () => {
    if (!evidencePromise || !deleteEvTarget) return;
    setBusy(true);
    try {
      await apiJson(`/api/promises/${evidencePromise.id}/evidences/${deleteEvTarget.id}`, {
        method: "DELETE",
      });
      setDeleteEvTarget(null);
      onNotify("Bukti realisasi dihapus.");
      await openEvidenceModal(evidencePromise);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus bukti.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteInfo) return;
    setBusy(true);
    try {
      const endpoint =
        deleteInfo.kind === "track"
          ? `/api/track-records/${deleteInfo.id}`
          : `/api/promises/${deleteInfo.id}`;
      await apiJson(endpoint, { method: "DELETE" });
      setDeleteInfo(null);
      onNotify("Catatan dihapus.");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus catatan.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Chip active={subTab === "track"} onClick={() => setSubTab("track")}>
            Rekam Jejak & Linimasa
          </Chip>
          <Chip active={subTab === "promises"} onClick={() => setSubTab("promises")}>
            Janji Politik
          </Chip>
        </div>
        <SearchField
          value={q}
          onChange={setQ}
          placeholder="Cari judul atau deskripsi..."
          className="w-full sm:w-72"
        />
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : subTab === "track" ? (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-3.5">Tokoh & Judul</th>
                <th className="p-3.5">Jenis</th>
                <th className="p-3.5">Verifikasi</th>
                <th className="p-3.5">Publikasi</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {tracks.map((t) => (
                <tr key={t.id}>
                  <td className="p-3.5 max-w-md">
                    <p className="text-[11px] font-semibold text-sage">{t.persons?.full_name || "Tokoh"}</p>
                    <p className="font-semibold text-ink">{t.title}</p>
                    <p className="line-clamp-1 text-ink-muted">{t.description}</p>
                  </td>
                  <td className="p-3.5">
                    <StatusBadge tone="muted">{t.entry_kind} · {t.category}</StatusBadge>
                  </td>
                  <td className="p-3.5">
                    <select
                      value={t.verification_status}
                      onChange={(e) =>
                        setPendingPatch({
                          kind: "track",
                          id: t.id,
                          label: `Ubah status verifikasi "${t.title}" menjadi ${e.target.value}?`,
                          patch: { verification_status: e.target.value },
                        })
                      }
                      className="h-8 rounded-lg border border-line bg-cream px-2 text-xs text-ink"
                    >
                      <option value="verified">verified</option>
                      <option value="partially_verified">partially_verified</option>
                      <option value="needs_review">needs_review</option>
                      <option value="unverified">unverified</option>
                      <option value="rejected">rejected</option>
                    </select>
                  </td>
                  <td className="p-3.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPendingPatch({
                          kind: "track",
                          id: t.id,
                          label: `${t.is_published ? "Tarik ke Draft" : "Terbitkan"} rekam jejak "${t.title}"?`,
                          patch: { is_published: !t.is_published },
                        })
                      }
                      className="text-left"
                    >
                      <StatusBadge tone={t.is_published ? "ok" : "warn"}>
                        {t.is_published ? "Terbit (klik ubah)" : "Draft (klik terbitkan)"}
                      </StatusBadge>
                    </button>
                  </td>
                  <td className="p-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => setDeleteInfo({ kind: "track", id: t.id, title: t.title })}
                      className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-rejected hover:bg-rejected/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-3.5">Tokoh & Janji</th>
                <th className="p-3.5">Sektor</th>
                <th className="p-3.5">Realisasi</th>
                <th className="p-3.5">Publikasi</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {promises.map((p) => (
                <tr key={p.id}>
                  <td className="p-3.5 max-w-md">
                    <p className="text-[11px] font-semibold text-sage">{p.persons?.full_name || "Tokoh"}</p>
                    <p className="font-semibold text-ink">{p.title}</p>
                    <p className="line-clamp-1 text-ink-muted">{p.description}</p>
                  </td>
                  <td className="p-3.5 text-ink-soft">{p.sector || "-"}</td>
                  <td className="p-3.5">
                    <select
                      value={p.status}
                      onChange={(e) =>
                        setPendingPatch({
                          kind: "promise",
                          id: p.id,
                          label: `Ubah status realisasi "${p.title}" menjadi ${e.target.value}?`,
                          patch: { status: e.target.value },
                        })
                      }
                      className="h-8 rounded-lg border border-line bg-cream px-2 text-xs text-ink"
                    >
                      <option value="not_started">not_started</option>
                      <option value="in_progress">in_progress</option>
                      <option value="partially_realized">partially_realized</option>
                      <option value="realized">realized</option>
                      <option value="not_realized">not_realized</option>
                      <option value="unverifiable">unverifiable</option>
                    </select>
                  </td>
                  <td className="p-3.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPendingPatch({
                          kind: "promise",
                          id: p.id,
                          label: `${p.is_published ? "Tarik ke Draft" : "Terbitkan"} janji "${p.title}"?`,
                          patch: { is_published: !p.is_published },
                        })
                      }
                    >
                      <StatusBadge tone={p.is_published ? "ok" : "warn"}>
                        {p.is_published ? "Terbit" : "Draft"}
                      </StatusBadge>
                    </button>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEvidenceModal(p)}
                        className={buttonClass.outline}
                      >
                        Bukti ({p.promise_evidences?.length ?? 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteInfo({ kind: "promise", id: p.id, title: p.title })}
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-rejected hover:bg-rejected/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <ConfirmModal
        open={Boolean(deleteInfo)}
        title="Hapus Catatan?"
        description={`"${deleteInfo?.title}" akan dihapus permanen.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteInfo(null)}
      />

      <ConfirmModal
        open={Boolean(pendingPatch)}
        title="Konfirmasi Perubahan Status"
        description={pendingPatch?.label ?? ""}
        confirmLabel="Terapkan Perubahan"
        busy={busy}
        onConfirm={confirmPendingPatch}
        onCancel={() => setPendingPatch(null)}
      />

      <AdminModal
        open={Boolean(evidencePromise)}
        title={`Bukti Realisasi — ${evidencePromise?.title ?? ""}`}
        onClose={() => setEvidencePromise(null)}
      >
        <div className="space-y-5">
          {evidences.length === 0 ? (
            <p className="rounded-xl border border-line bg-cream/60 p-4 text-xs text-ink-muted">
              Belum ada bukti realisasi tercatat untuk janji ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {evidences.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line bg-cream/40 p-3.5 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-semibold text-ink">{ev.title}</p>
                    {ev.description && <p className="text-ink-soft">{ev.description}</p>}
                    <p className="font-mono text-[11px] text-ink-muted">
                      Tanggal: {ev.evidence_date || "-"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={ev.verification_status}
                      onChange={(e) => updateEvidenceStatus(ev.id, e.target.value)}
                      className="h-8 rounded-lg border border-line bg-white px-2 text-xs text-ink"
                    >
                      <option value="verified">verified</option>
                      <option value="partially_verified">partially_verified</option>
                      <option value="needs_review">needs_review</option>
                      <option value="unverified">unverified</option>
                      <option value="rejected">rejected</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setDeleteEvTarget(ev)}
                      className="rounded-full p-2 text-rejected hover:bg-rejected/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={addEvidence} className="space-y-3 border-t border-line pt-4">
            <p className="text-xs font-semibold text-ink">Tambah Bukti Baru</p>
            <Field label="Judul Bukti" required>
              <input
                required
                value={evForm.title}
                onChange={(e) => setEvForm({ ...evForm, title: e.target.value })}
                className={inputClass}
                placeholder="Mis. Perpres No. X Tahun 2025 disahkan"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tanggal Bukti">
                <input
                  type="date"
                  value={evForm.evidence_date}
                  onChange={(e) => setEvForm({ ...evForm, evidence_date: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="URL Sumber Pendukung">
                <input
                  type="url"
                  value={evForm.source_url}
                  onChange={(e) => setEvForm({ ...evForm, source_url: e.target.value })}
                  className={inputClass}
                  placeholder="https://..."
                />
              </Field>
            </div>
            <Field label="Keterangan">
              <textarea
                rows={2}
                value={evForm.description}
                onChange={(e) => setEvForm({ ...evForm, description: e.target.value })}
                className={textareaClass}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="submit" disabled={busy} className={buttonClass.primary}>
                <Plus className="h-3.5 w-3.5" />
                {busy ? "Menyimpan..." : "Tambah Bukti"}
              </button>
            </div>
          </form>
        </div>
      </AdminModal>

      <ConfirmModal
        open={Boolean(deleteEvTarget)}
        title="Hapus Bukti Realisasi?"
        description={`Bukti "${deleteEvTarget?.title}" akan dihapus permanen.`}
        busy={busy}
        onConfirm={confirmDeleteEvidence}
        onCancel={() => setDeleteEvTarget(null)}
      />
    </div>
  );
}

// ============================================================
// 4. ISU STRATEGIS & ARTIKEL LITERASI
// ============================================================
interface IssueRow {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  related_law: string | null;
  is_published: boolean;
}

interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  publishedAt: string;
  readTime: number;
}

export function IssuesLiteracyPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [issues, setIssues] = useState<IssueRow[]>([]);
  const [articles, setArticles] = useState<ArticleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [articleModal, setArticleModal] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<IssueRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    title: "",
    category: "Pemilu",
    excerpt: "",
    content: "",
    read_time_minutes: "5",
    is_published: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [issRes, litRes] = await Promise.all([
        apiJson<{ ok: true; data: IssueRow[] }>("/api/issues?limit=50"),
        apiJson<{ ok: true; data: { articles: ArticleRow[] } }>("/api/literacy?type=articles"),
      ]);
      setIssues(issRes.data);
      setArticles(litRes.data.articles);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat isu & literasi.");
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

  const confirmToggleIssue = async () => {
    if (!toggleTarget) return;
    setBusy(true);
    try {
      await apiJson(`/api/issues/${toggleTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_published: !toggleTarget.is_published }),
      });
      setToggleTarget(null);
      onNotify("Status publikasi isu diperbarui.");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memperbarui isu.");
    } finally {
      setBusy(false);
    }
  };

  const saveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiJson("/api/literacy", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          read_time_minutes: Number(form.read_time_minutes) || 5,
        }),
      });
      setArticleModal(false);
      setForm({
        title: "",
        category: "Pemilu",
        excerpt: "",
        content: "",
        read_time_minutes: "5",
        is_published: true,
      });
      onNotify("Artikel literasi baru ditambahkan.");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menambah artikel.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="h-44 animate-pulse rounded-[22px] border border-line bg-white" />;
  }

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <h3 className="font-display text-xl text-ink">Isu Strategis Nasional</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {issues.map((i) => (
            <Card key={i.id} className="p-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-semibold text-ink">{i.title}</p>
                <p className="mt-1 text-xs text-ink-muted line-clamp-2">{i.summary}</p>
              </div>
              <button type="button" onClick={() => setToggleTarget(i)} className="shrink-0">
                <StatusBadge tone={i.is_published ? "ok" : "warn"}>
                  {i.is_published ? "Terbit" : "Draft"}
                </StatusBadge>
              </button>
            </Card>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-display text-xl text-ink flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-sage" />
            Artikel Pusat Literasi ({articles.length})
          </h3>
          <button type="button" onClick={() => setArticleModal(true)} className={buttonClass.primary}>
            <Plus className="h-4 w-4" />
            Tulis Artikel
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {articles.map((a) => (
            <Card key={a.id} className="p-4 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-ink-muted">
                <span className="font-semibold text-sage">{a.category}</span>
                <span>{a.readTime} mnt · {a.publishedAt}</span>
              </div>
              <p className="font-semibold text-ink">{a.title}</p>
              <p className="text-xs text-ink-muted line-clamp-2">{a.excerpt}</p>
            </Card>
          ))}
        </div>
      </div>

      <AdminModal
        open={articleModal}
        title="Tulis Artikel Literasi Baru"
        onClose={() => setArticleModal(false)}
      >
        <form onSubmit={saveArticle} className="space-y-4">
          <Field label="Judul Artikel" required>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={inputClass}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kategori">
              <input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Estimasi Baca (menit)">
              <input
                type="number"
                min={1}
                value={form.read_time_minutes}
                onChange={(e) => setForm({ ...form, read_time_minutes: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Ringkasan (Excerpt)">
            <input
              value={form.excerpt}
              onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="Konten Markdown" required>
            <textarea
              required
              rows={6}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className={textareaClass}
              placeholder="## Pendahuluan&#10;Tuliskan isi artikel..."
            />
          </Field>
            <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setArticleModal(false)} className={buttonClass.outline}>
              Batal
            </button>
            <button type="submit" disabled={busy} className={buttonClass.primary}>
              {busy ? "Menyimpan..." : "Terbitkan"}
            </button>
          </div>
        </form>
      </AdminModal>

      <ConfirmModal
        open={Boolean(toggleTarget)}
        title="Konfirmasi Publikasi Isu"
        description={`${toggleTarget?.is_published ? "Tarik ke Draft" : "Terbitkan ke publik"} isu "${toggleTarget?.title}"?`}
        confirmLabel="Terapkan"
        busy={busy}
        onConfirm={confirmToggleIssue}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Calendar, Edit3, Plus, Scale, ShieldCheck, Trash2, Users } from "lucide-react";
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

interface LookupItem {
  id: string;
  label: string;
}

// ============================================================
// 1. PANEL PEMILU (elections)
// ============================================================
interface ElectionRow {
  id: string;
  name: string;
  election_type: string;
  year: number;
  start_date: string | null;
  end_date: string | null;
  description: string | null;
}

export function ElectionsPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [rows, setRows] = useState<ElectionRow[]>([]);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ElectionRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ElectionRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    election_type: "Eksekutif",
    year: "2024",
    start_date: "",
    end_date: "",
    description: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "20" });
      if (q.trim()) qs.set("q", q.trim());
      const res = await apiJson<{
        ok: true;
        data: ElectionRow[];
        meta: { totalPages: number };
      }>(`/api/elections?${qs.toString()}`);
      setRows(res.data);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat pemilu.");
    } finally {
      setLoading(false);
    }
  }, [page, q, onNotify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setFormError(null);
    setForm({
      name: "",
      election_type: "Eksekutif",
      year: "2024",
      start_date: "",
      end_date: "",
      description: "",
    });
    setModalOpen(true);
  };

  const openEdit = (row: ElectionRow) => {
    setEditing(row);
    setFormError(null);
    setForm({
      name: row.name,
      election_type: row.election_type,
      year: String(row.year),
      start_date: row.start_date ?? "",
      end_date: row.end_date ?? "",
      description: row.description ?? "",
    });
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const yr = Number(form.year);
    if (!form.name.trim() || !Number.isFinite(yr) || yr < 1900 || yr > 2200) {
      setFormError("Nama pemilu dan tahun (1900–2200) wajib valid.");
      return;
    }
    if (form.start_date && form.end_date && form.end_date < form.start_date) {
      setFormError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        election_type: form.election_type.trim(),
        year: yr,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        description: form.description.trim() || null,
      };
      if (editing) {
        await apiJson(`/api/elections/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        onNotify("Data pemilu diperbarui.");
      } else {
        await apiJson("/api/elections", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onNotify("Pemilu baru ditambahkan.");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan pemilu.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiJson(`/api/elections/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      onNotify("Data pemilu dihapus.");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus pemilu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchField
          value={q}
          onChange={(v) => {
            setPage(1);
            setQ(v);
          }}
          placeholder="Cari nama atau jenis pemilu..."
          className="w-full sm:w-80"
        />
        <button type="button" onClick={openNew} className={buttonClass.primary}>
          <Plus className="h-4 w-4" />
          Tambah Pemilu
        </button>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-3.5">Pemilu</th>
                <th className="p-3.5">Jenis</th>
                <th className="p-3.5">Tahun</th>
                <th className="p-3.5">Periode</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="p-3.5">
                    <p className="font-semibold text-ink">{r.name}</p>
                    {r.description && <p className="line-clamp-1 text-ink-muted">{r.description}</p>}
                  </td>
                  <td className="p-3.5">
                    <StatusBadge tone="accent">{r.election_type}</StatusBadge>
                  </td>
                  <td className="p-3.5 font-mono text-ink">{r.year}</td>
                  <td className="p-3.5 font-mono text-ink-muted">
                    {r.start_date || "-"} s/d {r.end_date || "-"}
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={() => openEdit(r)} className={buttonClass.outline}>
                        <Edit3 className="h-3.5 w-3.5" />
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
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
        title={editing ? `Ubah Pemilu: ${editing.name}` : "Tambah Pemilu Baru"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={save} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rejected/40 bg-rejected/10 px-3.5 py-2 text-xs text-rejected">
              {formError}
            </div>
          )}
          <Field label="Nama Pemilu" required>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClass}
              placeholder="Mis. Pilpres 2024"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Jenis Pemilu" required>
              <input
                required
                value={form.election_type}
                onChange={(e) => setForm({ ...form, election_type: e.target.value })}
                className={inputClass}
                placeholder="Eksekutif / Legislatif / Pilkada"
              />
            </Field>
            <Field label="Tahun" required>
              <input
                type="number"
                required
                min={1900}
                max={2200}
                value={form.year}
                onChange={(e) => setForm({ ...form, year: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tanggal Mulai">
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Tanggal Selesai">
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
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
        title="Hapus Data Pemilu?"
        description={`Pemilu "${deleteTarget?.name}" (${deleteTarget?.year}) akan dihapus permanen.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ============================================================
// 2. PANEL PENCALONAN (candidacies)
// ============================================================
interface CandidacyRow {
  id: string;
  person_id: string;
  election_id: string;
  party_id: string | null;
  candidate_number: string | null;
  candidacy_role: string;
  result_status: string | null;
  vote_count: number | null;
  vision_mission: string | null;
  is_published: boolean;
  persons?: { full_name: string } | null;
  elections?: { name: string; year: number } | null;
  parties?: { short_name: string; name: string } | null;
}

export function CandidaciesPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [rows, setRows] = useState<CandidacyRow[]>([]);
  const [persons, setPersons] = useState<LookupItem[]>([]);
  const [elections, setElections] = useState<LookupItem[]>([]);
  const [parties, setParties] = useState<LookupItem[]>([]);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CandidacyRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CandidacyRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    person_id: "",
    election_id: "",
    party_id: "",
    candidacy_role: "Calon Presiden",
    candidate_number: "",
    result_status: "",
    vote_count: "",
    vision_mission: "",
    is_published: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "20" });
      if (q.trim()) qs.set("q", q.trim());
      const [candRes, perRes, elecRes, partRes] = await Promise.all([
        apiJson<{ ok: true; data: CandidacyRow[]; meta: { totalPages: number } }>(
          `/api/candidacies?${qs.toString()}`,
        ),
        apiJson<{ ok: true; data: { id: string; full_name: string }[] }>("/api/persons?limit=100"),
        apiJson<{ ok: true; data: { id: string; name: string; year: number }[] }>("/api/elections?limit=50"),
        apiJson<{ ok: true; data: { id: string; name: string; short_name: string }[] }>("/api/parties?limit=50"),
      ]);
      setRows(candRes.data);
      setTotalPages(candRes.meta?.totalPages ?? 1);
      setPersons(perRes.data.map((p) => ({ id: p.id, label: p.full_name })));
      setElections(elecRes.data.map((e) => ({ id: e.id, label: `${e.name} (${e.year})` })));
      setParties(partRes.data.map((p) => ({ id: p.id, label: p.short_name || p.name })));
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat pencalonan.");
    } finally {
      setLoading(false);
    }
  }, [page, q, onNotify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setFormError(null);
    setForm({
      person_id: persons[0]?.id ?? "",
      election_id: elections[0]?.id ?? "",
      party_id: "",
      candidacy_role: "Calon Legislatif DPR RI",
      candidate_number: "",
      result_status: "",
      vote_count: "",
      vision_mission: "",
      is_published: true,
    });
    setModalOpen(true);
  };

  const openEdit = (row: CandidacyRow) => {
    setEditing(row);
    setFormError(null);
    setForm({
      person_id: row.person_id,
      election_id: row.election_id,
      party_id: row.party_id ?? "",
      candidacy_role: row.candidacy_role,
      candidate_number: row.candidate_number ?? "",
      result_status: row.result_status ?? "",
      vote_count: row.vote_count != null ? String(row.vote_count) : "",
      vision_mission: row.vision_mission ?? "",
      is_published: row.is_published,
    });
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.person_id || !form.election_id || !form.candidacy_role.trim()) {
      setFormError("Tokoh, pemilu, dan peran pencalonan wajib dipilih.");
      return;
    }
    const vc = form.vote_count.trim() ? Number(form.vote_count) : null;
    if (vc !== null && (!Number.isFinite(vc) || vc < 0)) {
      setFormError("Jumlah suara tidak boleh negatif.");
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      const payload = {
        person_id: form.person_id,
        election_id: form.election_id,
        party_id: form.party_id || null,
        candidacy_role: form.candidacy_role.trim(),
        candidate_number: form.candidate_number.trim() || null,
        result_status: form.result_status.trim() || null,
        vote_count: vc,
        vision_mission: form.vision_mission.trim() || null,
        is_published: form.is_published,
      };
      if (editing) {
        await apiJson(`/api/candidacies/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        onNotify("Data pencalonan diperbarui.");
      } else {
        await apiJson("/api/candidacies", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onNotify("Pencalonan baru ditambahkan.");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan pencalonan.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiJson(`/api/candidacies/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      onNotify("Pencalonan dihapus.");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus pencalonan.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchField
          value={q}
          onChange={(v) => {
            setPage(1);
            setQ(v);
          }}
          placeholder="Cari peran pencalonan atau visi..."
          className="w-full sm:w-80"
        />
        <button type="button" onClick={openNew} className={buttonClass.primary}>
          <Plus className="h-4 w-4" />
          Tambah Pencalonan
        </button>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-3.5">Tokoh & Peran</th>
                <th className="p-3.5">Pemilu</th>
                <th className="p-3.5">Partai</th>
                <th className="p-3.5">Suara & Status</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="p-3.5">
                    <p className="font-semibold text-ink">{r.persons?.full_name || r.person_id}</p>
                    <p className="text-[11px] text-ink-muted">
                      {r.candidacy_role} {r.candidate_number ? `· No. ${r.candidate_number}` : ""}
                    </p>
                  </td>
                  <td className="p-3.5 text-ink-soft">
                    {r.elections ? `${r.elections.name} (${r.elections.year})` : "-"}
                  </td>
                  <td className="p-3.5">
                    <StatusBadge tone="muted">{r.parties?.short_name || "Independen"}</StatusBadge>
                  </td>
                  <td className="p-3.5 font-mono text-ink-soft">
                    {r.vote_count != null ? r.vote_count.toLocaleString("id-ID") : "-"} ·{" "}
                    {r.is_published ? "Terbit" : "Draft"}
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={() => openEdit(r)} className={buttonClass.outline}>
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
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
        title={editing ? "Ubah Data Pencalonan" : "Tambah Pencalonan Baru"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={save} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rejected/40 bg-rejected/10 px-3.5 py-2 text-xs text-rejected">
              {formError}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tokoh" required>
              <select
                value={form.person_id}
                onChange={(e) => setForm({ ...form, person_id: e.target.value })}
                className={inputClass}
              >
                {persons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Pemilu" required>
              <select
                value={form.election_id}
                onChange={(e) => setForm({ ...form, election_id: e.target.value })}
                className={inputClass}
              >
                {elections.map((el) => (
                  <option key={el.id} value={el.id}>
                    {el.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Partai Pengusung">
              <select
                value={form.party_id}
                onChange={(e) => setForm({ ...form, party_id: e.target.value })}
                className={inputClass}
              >
                <option value="">Independen / Tidak ada</option>
                {parties.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Peran Pencalonan" required>
              <input
                required
                value={form.candidacy_role}
                onChange={(e) => setForm({ ...form, candidacy_role: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Nomor Urut">
              <input
                value={form.candidate_number}
                onChange={(e) => setForm({ ...form, candidate_number: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status Hasil">
              <input
                value={form.result_status}
                onChange={(e) => setForm({ ...form, result_status: e.target.value })}
                className={inputClass}
                placeholder="Mis. terpilih / tidak terpilih"
              />
            </Field>
            <Field label="Jumlah Suara">
              <input
                type="number"
                min={0}
                value={form.vote_count}
                onChange={(e) => setForm({ ...form, vote_count: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Visi & Misi">
            <textarea
              rows={3}
              value={form.vision_mission}
              onChange={(e) => setForm({ ...form, vision_mission: e.target.value })}
              className={textareaClass}
            />
          </Field>
          <label className="flex items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
            />
            Terbitkan secara publik
          </label>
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
        title="Hapus Pencalonan?"
        description={`Pencalonan "${deleteTarget?.persons?.full_name || ""}" pada "${deleteTarget?.elections?.name || ""}" akan dihapus permanen.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ============================================================
// 3. PANEL JABATAN & RIWAYAT JABATAN (positions & appointments)
// ============================================================
interface PositionRow {
  id: string;
  name: string;
  slug: string | null;
  position_level: string | null;
  position_type: string | null;
  description: string | null;
  is_elected: boolean;
}

interface AppointmentRow {
  id: string;
  person_id: string;
  position_id: string;
  organization_id: string;
  start_date: string | null;
  end_date: string | null;
  is_acting: boolean;
  appointment_status: string;
  notes: string | null;
  is_published: boolean;
  persons?: { full_name: string } | null;
  positions?: { name: string } | null;
  organizations?: { name: string } | null;
}

export function PositionsAppointmentsPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [subTab, setSubTab] = useState<"positions" | "appointments">("positions");
  const [positions, setPositions] = useState<PositionRow[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [persons, setPersons] = useState<LookupItem[]>([]);
  const [orgs, setOrgs] = useState<LookupItem[]>([]);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [posModal, setPosModal] = useState(false);
  const [editingPos, setEditingPos] = useState<PositionRow | null>(null);
  const [posForm, setPosForm] = useState({
    name: "",
    position_level: "nasional",
    position_type: "eksekutif",
    description: "",
    is_elected: true,
  });

  const [apptModal, setApptModal] = useState(false);
  const [editingAppt, setEditingAppt] = useState<AppointmentRow | null>(null);
  const [apptForm, setApptForm] = useState({
    person_id: "",
    position_id: "",
    organization_id: "",
    start_date: "",
    end_date: "",
    appointment_status: "active",
    is_acting: false,
    notes: "",
    is_published: true,
  });

  const [deleteTarget, setDeleteTarget] = useState<{ kind: "pos" | "appt"; id: string; label: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "20" });
      if (q.trim()) qs.set("q", q.trim());
      const [posRes, apptRes, perRes, orgRes] = await Promise.all([
        apiJson<{ ok: true; data: PositionRow[]; meta: { totalPages: number } }>(
          subTab === "positions" ? `/api/positions?${qs.toString()}` : "/api/positions?limit=100",
        ),
        apiJson<{ ok: true; data: AppointmentRow[]; meta: { totalPages: number } }>(
          subTab === "appointments" ? `/api/appointments?${qs.toString()}` : "/api/appointments?limit=10",
        ),
        apiJson<{ ok: true; data: { id: string; full_name: string }[] }>("/api/persons?limit=100"),
        apiJson<{ ok: true; data: { id: string; name: string }[] }>("/api/organizations?limit=100"),
      ]);
      setPositions(posRes.data);
      setAppointments(apptRes.data);
      setTotalPages(subTab === "positions" ? posRes.meta?.totalPages ?? 1 : apptRes.meta?.totalPages ?? 1);
      setPersons(perRes.data.map((p) => ({ id: p.id, label: p.full_name })));
      setOrgs(orgRes.data.map((o) => ({ id: o.id, label: o.name })));
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat jabatan.");
    } finally {
      setLoading(false);
    }
  }, [subTab, page, q, onNotify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const savePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!posForm.name.trim()) {
      setFormError("Nama jabatan wajib diisi.");
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      const payload = {
        name: posForm.name.trim(),
        position_level: posForm.position_level.trim() || null,
        position_type: posForm.position_type.trim() || null,
        description: posForm.description.trim() || null,
        is_elected: posForm.is_elected,
      };
      if (editingPos) {
        await apiJson(`/api/positions/${editingPos.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        onNotify("Jabatan diperbarui.");
      } else {
        await apiJson("/api/positions", { method: "POST", body: JSON.stringify(payload) });
        onNotify("Jabatan baru ditambahkan.");
      }
      setPosModal(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan jabatan.");
    } finally {
      setBusy(false);
    }
  };

  const saveAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptForm.person_id || !apptForm.position_id || !apptForm.organization_id) {
      setFormError("Tokoh, jabatan, dan lembaga wajib dipilih.");
      return;
    }
    if (apptForm.start_date && apptForm.end_date && apptForm.end_date < apptForm.start_date) {
      setFormError("Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      const payload = {
        person_id: apptForm.person_id,
        position_id: apptForm.position_id,
        organization_id: apptForm.organization_id,
        start_date: apptForm.start_date || null,
        end_date: apptForm.end_date || null,
        appointment_status: apptForm.appointment_status,
        is_acting: apptForm.is_acting,
        notes: apptForm.notes.trim() || null,
        is_published: apptForm.is_published,
      };
      if (editingAppt) {
        await apiJson(`/api/appointments/${editingAppt.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        onNotify("Riwayat jabatan diperbarui.");
      } else {
        await apiJson("/api/appointments", { method: "POST", body: JSON.stringify(payload) });
        onNotify("Riwayat jabatan ditambahkan.");
      }
      setApptModal(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan riwayat jabatan.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const url =
        deleteTarget.kind === "pos"
          ? `/api/positions/${deleteTarget.id}`
          : `/api/appointments/${deleteTarget.id}`;
      await apiJson(url, { method: "DELETE" });
      setDeleteTarget(null);
      onNotify("Data berhasil dihapus.");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Chip
            active={subTab === "positions"}
            onClick={() => {
              setPage(1);
              setSubTab("positions");
            }}
          >
            Daftar Jabatan
          </Chip>
          <Chip
            active={subTab === "appointments"}
            onClick={() => {
              setPage(1);
              setSubTab("appointments");
            }}
          >
            Riwayat Jabatan Pejabat
          </Chip>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            value={q}
            onChange={(v) => {
              setPage(1);
              setQ(v);
            }}
            placeholder={subTab === "positions" ? "Cari jabatan..." : "Cari catatan jabatan..."}
            className="w-60"
          />
          {subTab === "positions" ? (
            <button
              type="button"
              onClick={() => {
                setEditingPos(null);
                setFormError(null);
                setPosForm({
                  name: "",
                  position_level: "nasional",
                  position_type: "eksekutif",
                  description: "",
                  is_elected: true,
                });
                setPosModal(true);
              }}
              className={buttonClass.primary}
            >
              <Plus className="h-4 w-4" />
              Tambah Jabatan
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditingAppt(null);
                setFormError(null);
                setApptForm({
                  person_id: persons[0]?.id ?? "",
                  position_id: positions[0]?.id ?? "",
                  organization_id: orgs[0]?.id ?? "",
                  start_date: "",
                  end_date: "",
                  appointment_status: "active",
                  is_acting: false,
                  notes: "",
                  is_published: true,
                });
                setApptModal(true);
              }}
              className={buttonClass.primary}
            >
              <Plus className="h-4 w-4" />
              Tambah Riwayat Jabatan
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : subTab === "positions" ? (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-3.5">Nama Jabatan</th>
                <th className="p-3.5">Level & Tipe</th>
                <th className="p-3.5">Pemilihan</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {positions.map((pos) => (
                <tr key={pos.id}>
                  <td className="p-3.5 font-semibold text-ink">{pos.name}</td>
                  <td className="p-3.5 text-ink-soft">
                    {pos.position_level || "-"} · {pos.position_type || "-"}
                  </td>
                  <td className="p-3.5">
                    <StatusBadge tone={pos.is_elected ? "accent" : "muted"}>
                      {pos.is_elected ? "Dipilih langsung" : "Penunjukan"}
                    </StatusBadge>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPos(pos);
                          setFormError(null);
                          setPosForm({
                            name: pos.name,
                            position_level: pos.position_level ?? "",
                            position_type: pos.position_type ?? "",
                            description: pos.description ?? "",
                            is_elected: pos.is_elected,
                          });
                          setPosModal(true);
                        }}
                        className={buttonClass.outline}
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: "pos", id: pos.id, label: pos.name })}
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
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-3.5">Tokoh & Jabatan</th>
                <th className="p-3.5">Lembaga</th>
                <th className="p-3.5">Periode</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {appointments.map((a) => (
                <tr key={a.id}>
                  <td className="p-3.5">
                    <p className="font-semibold text-ink">{a.persons?.full_name || a.person_id}</p>
                    <p className="text-[11px] text-sage">{a.positions?.name || a.position_id}</p>
                  </td>
                  <td className="p-3.5 text-ink-soft">{a.organizations?.name || "-"}</td>
                  <td className="p-3.5 font-mono text-ink-muted">
                    {a.start_date || "?"} — {a.end_date || "sekarang"}
                  </td>
                  <td className="p-3.5">
                    <StatusBadge tone={a.appointment_status === "active" ? "ok" : "muted"}>
                      {a.appointment_status}
                    </StatusBadge>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAppt(a);
                          setFormError(null);
                          setApptForm({
                            person_id: a.person_id,
                            position_id: a.position_id,
                            organization_id: a.organization_id,
                            start_date: a.start_date ?? "",
                            end_date: a.end_date ?? "",
                            appointment_status: a.appointment_status,
                            is_acting: a.is_acting,
                            notes: a.notes ?? "",
                            is_published: a.is_published,
                          });
                          setApptModal(true);
                        }}
                        className={buttonClass.outline}
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            kind: "appt",
                            id: a.id,
                            label: `${a.persons?.full_name || "Tokoh"} - ${a.positions?.name || "Jabatan"}`,
                          })
                        }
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
        open={posModal}
        title={editingPos ? `Ubah Jabatan: ${editingPos.name}` : "Tambah Jabatan Baru"}
        onClose={() => setPosModal(false)}
      >
        <form onSubmit={savePosition} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rejected/40 bg-rejected/10 px-3.5 py-2 text-xs text-rejected">
              {formError}
            </div>
          )}
          <Field label="Nama Jabatan" required>
            <input
              required
              value={posForm.name}
              onChange={(e) => setPosForm({ ...posForm, name: e.target.value })}
              className={inputClass}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tingkat">
              <input
                value={posForm.position_level}
                onChange={(e) => setPosForm({ ...posForm, position_level: e.target.value })}
                className={inputClass}
                placeholder="nasional / provinsi / kabupaten"
              />
            </Field>
            <Field label="Jenis">
              <input
                value={posForm.position_type}
                onChange={(e) => setPosForm({ ...posForm, position_type: e.target.value })}
                className={inputClass}
                placeholder="eksekutif / legislatif"
              />
            </Field>
          </div>
          <Field label="Deskripsi">
            <textarea
              rows={2}
              value={posForm.description}
              onChange={(e) => setPosForm({ ...posForm, description: e.target.value })}
              className={textareaClass}
            />
          </Field>
          <label className="flex items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={posForm.is_elected}
              onChange={(e) => setPosForm({ ...posForm, is_elected: e.target.checked })}
            />
            Jabatan hasil pemilihan umum (elected)
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPosModal(false)} className={buttonClass.outline}>
              Batal
            </button>
            <button type="submit" disabled={busy} className={buttonClass.primary}>
              {busy ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminModal
        open={apptModal}
        title={editingAppt ? "Ubah Riwayat Jabatan" : "Tambah Riwayat Jabatan"}
        onClose={() => setApptModal(false)}
      >
        <form onSubmit={saveAppointment} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rejected/40 bg-rejected/10 px-3.5 py-2 text-xs text-rejected">
              {formError}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Tokoh" required>
              <select
                value={apptForm.person_id}
                onChange={(e) => setApptForm({ ...apptForm, person_id: e.target.value })}
                className={inputClass}
              >
                {persons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Jabatan" required>
              <select
                value={apptForm.position_id}
                onChange={(e) => setApptForm({ ...apptForm, position_id: e.target.value })}
                className={inputClass}
              >
                {positions.map((pos) => (
                  <option key={pos.id} value={pos.id}>
                    {pos.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Lembaga" required>
              <select
                value={apptForm.organization_id}
                onChange={(e) => setApptForm({ ...apptForm, organization_id: e.target.value })}
                className={inputClass}
              >
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Mulai Menjabat">
              <input
                type="date"
                value={apptForm.start_date}
                onChange={(e) => setApptForm({ ...apptForm, start_date: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Selesai Menjabat">
              <input
                type="date"
                value={apptForm.end_date}
                onChange={(e) => setApptForm({ ...apptForm, end_date: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Status">
              <select
                value={apptForm.appointment_status}
                onChange={(e) => setApptForm({ ...apptForm, appointment_status: e.target.value })}
                className={inputClass}
              >
                <option value="active">active</option>
                <option value="completed">completed</option>
                <option value="resigned">resigned</option>
                <option value="dismissed">dismissed</option>
                <option value="replaced">replaced</option>
                <option value="unknown">unknown</option>
              </select>
            </Field>
          </div>
          <Field label="Catatan">
            <textarea
              rows={2}
              value={apptForm.notes}
              onChange={(e) => setApptForm({ ...apptForm, notes: e.target.value })}
              className={textareaClass}
            />
          </Field>
          <div className="flex flex-wrap gap-6 text-xs text-ink">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={apptForm.is_acting}
                onChange={(e) => setApptForm({ ...apptForm, is_acting: e.target.checked })}
              />
              Pelaksana Tugas (Plt/Pj)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={apptForm.is_published}
                onChange={(e) => setApptForm({ ...apptForm, is_published: e.target.checked })}
              />
              Terbitkan secara publik
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setApptModal(false)} className={buttonClass.outline}>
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
        title="Hapus Data Jabatan?"
        description={`"${deleteTarget?.label}" akan dihapus permanen.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ============================================================
// 4. PANEL POSISI ISU (issue_stances)
// ============================================================
interface StanceRow {
  id: string;
  person_id: string;
  issue_id: string;
  stance: string;
  description: string | null;
  statement_date: string | null;
  verification_status: string;
  is_published: boolean;
  persons?: { full_name: string } | null;
  issues?: { title: string } | null;
}

export function IssueStancesPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [rows, setRows] = useState<StanceRow[]>([]);
  const [persons, setPersons] = useState<LookupItem[]>([]);
  const [issues, setIssues] = useState<LookupItem[]>([]);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StanceRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StanceRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    person_id: "",
    issue_id: "",
    stance: "",
    description: "",
    statement_date: "",
    verification_status: "verified",
    is_published: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "20" });
      if (q.trim()) qs.set("q", q.trim());
      const [stRes, perRes, issRes] = await Promise.all([
        apiJson<{ ok: true; data: StanceRow[]; meta: { totalPages: number } }>(
          `/api/issue-stances?${qs.toString()}`,
        ),
        apiJson<{ ok: true; data: { id: string; full_name: string }[] }>("/api/persons?limit=100"),
        apiJson<{ ok: true; data: { id: string; title: string }[] }>("/api/issues?limit=50"),
      ]);
      setRows(stRes.data);
      setTotalPages(stRes.meta?.totalPages ?? 1);
      setPersons(perRes.data.map((p) => ({ id: p.id, label: p.full_name })));
      setIssues(issRes.data.map((i) => ({ id: i.id, label: i.title })));
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Gagal memuat posisi isu.");
    } finally {
      setLoading(false);
    }
  }, [page, q, onNotify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setFormError(null);
    setForm({
      person_id: persons[0]?.id ?? "",
      issue_id: issues[0]?.id ?? "",
      stance: "",
      description: "",
      statement_date: "",
      verification_status: "verified",
      is_published: true,
    });
    setModalOpen(true);
  };

  const openEdit = (row: StanceRow) => {
    setEditing(row);
    setFormError(null);
    setForm({
      person_id: row.person_id,
      issue_id: row.issue_id,
      stance: row.stance,
      description: row.description ?? "",
      statement_date: row.statement_date ?? "",
      verification_status: row.verification_status,
      is_published: row.is_published,
    });
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.person_id || !form.issue_id || !form.stance.trim()) {
      setFormError("Tokoh, isu strategis, dan ringkasan posisi wajib diisi.");
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      const payload = {
        person_id: form.person_id,
        issue_id: form.issue_id,
        stance: form.stance.trim(),
        description: form.description.trim() || null,
        statement_date: form.statement_date || null,
        verification_status: form.verification_status,
        is_published: form.is_published,
      };
      if (editing) {
        await apiJson(`/api/issue-stances/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        onNotify("Posisi isu diperbarui.");
      } else {
        await apiJson("/api/issue-stances", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onNotify("Posisi isu baru ditambahkan.");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan posisi isu.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiJson(`/api/issue-stances/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      onNotify("Posisi isu dihapus.");
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus posisi isu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchField
          value={q}
          onChange={(v) => {
            setPage(1);
            setQ(v);
          }}
          placeholder="Cari sikap atau deskripsi isu..."
          className="w-full sm:w-80"
        />
        <button type="button" onClick={openNew} className={buttonClass.primary}>
          <Plus className="h-4 w-4" />
          Tambah Posisi Isu
        </button>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-[22px] border border-line bg-white" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-cream/60 text-ink-muted uppercase">
                <th className="p-3.5">Tokoh & Isu</th>
                <th className="p-3.5">Sikap</th>
                <th className="p-3.5">Verifikasi</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="p-3.5">
                    <p className="font-semibold text-ink">{r.persons?.full_name || r.person_id}</p>
                    <p className="text-[11px] text-sage">{r.issues?.title || r.issue_id}</p>
                  </td>
                  <td className="p-3.5 max-w-md">
                    <p className="font-semibold text-ink">{r.stance}</p>
                    {r.description && <p className="line-clamp-1 text-ink-muted">{r.description}</p>}
                  </td>
                  <td className="p-3.5">
                    <StatusBadge tone={r.is_published ? "ok" : "warn"}>
                      {r.verification_status} · {r.is_published ? "Terbit" : "Draft"}
                    </StatusBadge>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={() => openEdit(r)} className={buttonClass.outline}>
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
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
        title={editing ? "Ubah Posisi Isu" : "Tambah Posisi Isu"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={save} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rejected/40 bg-rejected/10 px-3.5 py-2 text-xs text-rejected">
              {formError}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tokoh" required>
              <select
                value={form.person_id}
                onChange={(e) => setForm({ ...form, person_id: e.target.value })}
                className={inputClass}
              >
                {persons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Isu Strategis" required>
              <select
                value={form.issue_id}
                onChange={(e) => setForm({ ...form, issue_id: e.target.value })}
                className={inputClass}
              >
                {issues.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Sikap / Posisi Ringkas" required>
            <input
              required
              value={form.stance}
              onChange={(e) => setForm({ ...form, stance: e.target.value })}
              className={inputClass}
              placeholder="Mis. Mendukung transisi energi terbarukan bertahap"
            />
          </Field>
          <Field label="Penjelasan Lengkap">
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={textareaClass}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tanggal Pernyataan">
              <input
                type="date"
                value={form.statement_date}
                onChange={(e) => setForm({ ...form, statement_date: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Status Verifikasi">
              <select
                value={form.verification_status}
                onChange={(e) => setForm({ ...form, verification_status: e.target.value })}
                className={inputClass}
              >
                <option value="verified">verified</option>
                <option value="partially_verified">partially_verified</option>
                <option value="needs_review">needs_review</option>
                <option value="unverified">unverified</option>
                <option value="rejected">rejected</option>
              </select>
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
            />
            Terbitkan secara publik
          </label>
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
        title="Hapus Posisi Isu?"
        description={`Sikap "${deleteTarget?.stance}" milik ${deleteTarget?.persons?.full_name || "tokoh"} akan dihapus permanen.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// suppress unused icon warning cleanly if needed
void Calendar;
void Scale;
void ShieldCheck;
void Users;

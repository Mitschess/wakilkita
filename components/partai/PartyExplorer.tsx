"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeft, ArrowLeftRight, SearchX, X } from "lucide-react";
import type { Party } from "@/lib/data/parties";
import { PartyCard } from "@/components/partai/PartyCard";
import { categoryIcon, sentimentBadge, sentimentLabel } from "@/lib/party/display";
import { Card, EmptyState, PartyMark, SearchField, buttonClass, cx } from "@/components/ui/kit";

const MAX_COMPARE = 4;

function ComparisonTable({ parties }: { parties: Party[] }) {
  const rows: { label: string; render: (p: Party) => React.ReactNode }[] = [
    { label: "Ketua umum", render: (p) => <span className="font-semibold text-ink">{p.chairman}</span> },
    { label: "Berdiri", render: (p) => p.founded },
    {
      label: "Kursi DPR 2024",
      render: (p) => (
        <div>
          <span className="font-display text-[26px] font-medium text-ink tabular-nums">{p.dprSeats2024}</span>
          <span className="ml-1 text-[12px] text-ink-muted">/ 580</span>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mist">
            <div className="h-full rounded-full" style={{ width: `${(p.dprSeats2024 / 120) * 100}%`, backgroundColor: p.color }} />
          </div>
        </div>
      ),
    },
    {
      label: "Suara Pemilu 2024",
      render: (p) => {
        const r = p.electionResults?.[p.electionResults.length - 1];
        return r ? (
          <div>
            <span className="font-display text-[22px] font-medium text-ink tabular-nums">{r.percentage.toFixed(2)}%</span>
            <p className="text-[12px] text-ink-muted">{r.votes.toLocaleString("id-ID")} suara</p>
          </div>
        ) : (
          "—"
        );
      },
    },
    {
      label: "Ideologi",
      render: (p) => (
        <div className="flex flex-wrap gap-1.5">
          {p.ideology.slice(0, 3).map((i) => (
            <span key={i} className="rounded-full border border-line px-2.5 py-0.5 text-[12px] text-ink-soft">
              {i}
            </span>
          ))}
        </div>
      ),
    },
    {
      label: "Fokus utama",
      render: (p) => (
        <ul className="space-y-1">
          {p.focusAreas.slice(0, 3).map((a) => (
            <li key={a} className="flex gap-2">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
              {a}
            </li>
          ))}
        </ul>
      ),
    },
    {
      label: "Program unggulan",
      render: (p) => (
        <ul className="space-y-1.5">
          {p.keyPrograms.slice(0, 3).map((prog) => (
            <li key={prog} className="rounded-xl bg-surface-sunken px-3 py-2 text-[12.5px] leading-snug">
              {prog}
            </li>
          ))}
        </ul>
      ),
    },
    {
      label: "Rekam jejak",
      render: (p) => (
        <ul className="space-y-2.5">
          {p.trackRecords.slice(0, 2).map((tr) => {
            const Icon = categoryIcon(tr.category);
            return (
              <li key={tr.id} className="flex gap-2">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                <div>
                  <p className="line-clamp-2 text-[12.5px] font-semibold text-ink">{tr.title}</p>
                  <span className={cx("mt-1 inline-block rounded-full px-2 py-0.5 text-[10.5px] font-semibold", sentimentBadge(tr.sentiment))}>
                    {sentimentLabel(tr.sentiment)} · {tr.year}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      ),
    },
    {
      label: "Visi",
      render: (p) => <p className="line-clamp-5 font-display text-[14.5px] italic leading-relaxed text-ink">&ldquo;{p.vision}&rdquo;</p>,
    },
  ];

  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-left text-[13.5px] text-ink-soft">
        <thead>
          <tr className="border-b border-line">
            <th className="w-40 p-5 align-bottom">
              <span className="eyebrow text-ink-muted">Aspek</span>
            </th>
            {parties.map((p) => (
              <th key={p.id} className="p-5 align-bottom">
                <div className="flex items-center gap-3">
                  <PartyMark logoUrl={p.logoUrl} shortName={p.shortName} color={p.color} size={44} className="rounded-xl border border-line" />
                  <div className="min-w-0">
                    <p className="font-display text-[20px] font-medium leading-none text-ink">{p.shortName}</p>
                    <p className="mt-1 line-clamp-1 text-[12px] font-normal text-ink-muted">{p.name}</p>
                  </div>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.label} className="align-top">
              <td className="bg-cream/50 p-5 text-[12.5px] font-semibold text-ink">{row.label}</td>
              {parties.map((p) => (
                <td key={p.id} className="p-5">
                  {row.render(p)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export function PartyExplorer({ parties, officialCounts }: { parties: Party[]; officialCounts: Record<string, number> }) {
  const [query, setQuery] = useState("");
  const [compareMode, setCompareMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return parties;
    return parties.filter((p) => `${p.name} ${p.shortName} ${p.chairman} ${p.ideology.join(" ")}`.toLowerCase().includes(q));
  }, [parties, query]);

  const selected = selectedIds.map((id) => parties.find((p) => p.id === id)).filter((p): p is Party => Boolean(p));

  const toggle = (id: string) =>
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : ids.length >= MAX_COMPARE ? ids : [...ids, id]));

  if (comparing && selected.length >= 2) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow text-sage">Perbandingan</p>
            <h2 className="mt-1 font-display text-[30px] font-medium tracking-tight text-ink">
              {selected.map((p) => p.shortName).join(" vs ")}
            </h2>
          </div>
          <button type="button" onClick={() => setComparing(false)} className={buttonClass.outline}>
            <ArrowLeft className="h-4 w-4" /> Ubah pilihan
          </button>
        </div>
        <ComparisonTable parties={selected} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchField value={query} onChange={setQuery} placeholder="Cari partai, ketua umum, atau ideologi" className="flex-1" />
        <button
          type="button"
          onClick={() => {
            setCompareMode((v) => !v);
            setSelectedIds([]);
          }}
          aria-pressed={compareMode}
          className={cx(compareMode ? buttonClass.primary : buttonClass.outline, "h-12 px-5")}
        >
          <ArrowLeftRight className="h-4 w-4" />
          {compareMode ? "Selesai memilih" : "Bandingkan partai"}
        </button>
      </div>

      {compareMode && (
        <p className="rounded-2xl bg-gold-50 px-4 py-3 text-[13.5px] text-sage">
          Pilih 2–{MAX_COMPARE} partai untuk dibandingkan berdampingan.
        </p>
      )}

      {filtered.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((party) => (
            <PartyCard
              key={party.id}
              party={party}
              officials={officialCounts[party.shortName]}
              compareMode={compareMode}
              isSelected={selectedIds.includes(party.id)}
              onToggleSelect={() => toggle(party.id)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<SearchX className="h-5 w-5" />}
          title="Partai tidak ditemukan"
          description="Coba kata kunci lain, misalnya singkatan partai atau nama ketua umum."
          action={
            <button type="button" onClick={() => setQuery("")} className={buttonClass.outline}>
              Hapus pencarian
            </button>
          }
        />
      )}

      {compareMode && selected.length > 0 && (
        <div className="fixed inset-x-0 bottom-5 z-40 flex justify-center px-4">
          <div className="flex w-full max-w-xl items-center gap-3 rounded-full border border-line bg-white/95 p-2 pl-4 shadow-lift backdrop-blur-xl animate-fade-in-up">
            <div className="flex -space-x-2">
              {selected.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggle(p.id)}
                  title={`Hapus ${p.shortName}`}
                  className="group relative"
                >
                  <PartyMark logoUrl={p.logoUrl} shortName={p.shortName} color={p.color} size={36} className="rounded-full border border-line ring-2 ring-white" />
                  <span className="absolute inset-0 hidden items-center justify-center rounded-full bg-ink/60 text-white group-hover:flex">
                    <X className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>
            <p className="min-w-0 flex-1 truncate text-[13px] text-ink-soft">
              <strong className="font-semibold text-ink">{selected.length}</strong> dari {MAX_COMPARE} partai
            </p>
            <button
              type="button"
              disabled={selected.length < 2}
              onClick={() => setComparing(true)}
              className={cx(buttonClass.primary, "h-11")}
            >
              {selected.length < 2 ? "Pilih 1 lagi" : "Bandingkan"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

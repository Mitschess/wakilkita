"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Check, Plus } from "lucide-react";
import type { Party } from "@/lib/data/parties";
import { PartyMark, cx } from "@/components/ui/kit";

interface PartyCardProps {
  party: Party;
  officials?: number;
  isSelected: boolean;
  onToggleSelect: () => void;
  compareMode: boolean;
}

export function PartyCard({ party, officials, isSelected, onToggleSelect, compareMode }: PartyCardProps) {
  const latest = party.electionResults?.[party.electionResults.length - 1];

  return (
    <article
      className={cx(
        "group relative flex h-full flex-col overflow-hidden rounded-[24px] border bg-white transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-28px_rgba(18,19,23,0.4)]",
        isSelected ? "border-sage ring-2 ring-sage/30" : "border-line",
      )}
    >
      <div aria-hidden className="h-1.5" style={{ backgroundColor: party.color }} />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full opacity-[0.12] blur-2xl transition-opacity group-hover:opacity-25"
        style={{ backgroundColor: party.color }}
      />

      <Link href={`/partai/${party.slug}`} className="relative flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <PartyMark logoUrl={party.logoUrl} shortName={party.shortName} color={party.color} size={56} className="rounded-2xl border border-line" />
          {!compareMode && <span className="font-mono text-[11px] text-ink-muted">Sejak {party.founded}</span>}
        </div>
        <h3 className="mt-5 font-display text-[26px] font-medium leading-none tracking-tight text-ink">{party.shortName}</h3>
        <p className="mt-1.5 line-clamp-2 min-h-[2.6em] text-[12.5px] leading-snug text-ink-muted">{party.name}</p>
        <p className="mt-3 text-[13px] text-ink-soft">
          <span className="text-ink-muted">Ketua umum · </span>
          {party.chairman}
        </p>

        <dl className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line text-center">
          {[
            { label: "Kursi DPR", value: party.dprSeats2024 },
            { label: "Suara 2024", value: latest ? `${latest.percentage.toFixed(1)}%` : "—" },
            { label: "Pejabat", value: officials ?? "—" },
          ].map((s) => (
            <div key={s.label} className="bg-white px-2 py-2.5">
              <dd className="font-display text-[19px] font-medium leading-none text-ink tabular-nums">{s.value}</dd>
              <dt className="mt-1 text-[10.5px] text-ink-muted">{s.label}</dt>
            </div>
          ))}
        </dl>

        <span className="mt-auto flex items-center gap-1.5 pt-5 text-[13px] font-semibold text-ink">
          Lihat profil
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>

      {compareMode && (
        <button
          type="button"
          onClick={onToggleSelect}
          aria-pressed={isSelected}
          className={cx(
            "absolute right-4 top-6 flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-colors",
            isSelected ? "border-sage bg-sage text-white" : "border-line bg-white text-ink hover:border-ink",
          )}
        >
          {isSelected ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {isSelected ? "Dipilih" : "Pilih"}
        </button>
      )}
    </article>
  );
}

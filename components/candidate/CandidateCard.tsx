"use client";

import React from "react";
import Link from "next/link";
import { Check, Plus } from "lucide-react";
import { Candidate } from "@/lib/types";
import { useCompare } from "@/lib/context/CompareContext";
import { avatarFallback, createInitialAvatar } from "@/lib/avatar";
import { OFFICE_KIND_LABELS } from "@/lib/data/officials";

interface Props {
  candidate: Candidate;
}

export const CandidateCard: React.FC<Props> = ({ candidate }) => {
  const { toggleCandidate, isSelected } = useCompare();
  const selected = isSelected(candidate.id);
  const office = candidate.currentOffice;
  const badge = office ? OFFICE_KIND_LABELS[office.kind] : candidate.election.type;
  const subtitle = !office
    ? candidate.constituency.name
    : office.kind === "anggota_dpr"
      ? office.region
      : office.title;

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-[22px] border bg-white transition-all duration-500 ease-out hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(18,19,23,0.35)] ${
        selected ? "border-sage ring-2 ring-sage/30" : "border-line"
      }`}
    >
      <Link href={`/kandidat/${candidate.slug}`} className="flex flex-1 flex-col">
        <div className="relative aspect-[4/4.4] overflow-hidden bg-mist">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={candidate.photoUrl || createInitialAvatar(candidate.name)}
            onError={avatarFallback(candidate.name)}
            alt={candidate.name}
            loading="lazy"
            className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
          <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/45 to-transparent" />
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-ink backdrop-blur">
            {office?.acting ? `Plt. ${badge}` : badge}
          </span>
          {candidate.profileDepth !== "directory" && (
            <span className="absolute bottom-3 left-3 rounded-full bg-sage px-2.5 py-1 text-[10.5px] font-semibold text-white">
              Profil lengkap
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-2 p-4">
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: candidate.party.color }}
              aria-hidden
            />
            <span className="truncate text-[11.5px] font-medium text-ink-muted">
              {candidate.party.shortName}
            </span>
          </div>
          <h3 className="font-display text-[17px] font-medium leading-snug text-ink line-clamp-2">
            {candidate.name}
          </h3>
          <p className="mt-auto truncate text-[12.5px] text-ink-soft">{subtitle}</p>
        </div>
      </Link>

      <button
        type="button"
        onClick={() => toggleCandidate(candidate.id, candidate)}
        aria-pressed={selected}
        title={selected ? "Hapus dari perbandingan" : "Tambahkan ke perbandingan"}
        className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur transition-all ${
          selected
            ? "border-sage bg-sage text-white"
            : "border-white/60 bg-white/85 text-ink opacity-90 hover:bg-white group-hover:opacity-100"
        }`}
      >
        {selected ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      </button>
    </article>
  );
};

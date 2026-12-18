import React from "react";
import Link from "next/link";
import type { Candidate } from "@/lib/types";
import { OFFICE_KIND_LABELS } from "@/lib/data/officials";
import { createInitialAvatar } from "@/lib/avatar";

// Dinding wajah pejabat di hero beranda. Murni CSS (tanpa JS):
// tiap kolom diulang dua kali lalu digeser -50% agar loop mulus.

function regionOf(c: Candidate) {
  const o = c.currentOffice;
  if (!o) return c.constituency.name;
  if (o.kind === "anggota_dpr") return c.constituency.name;
  return o.region ?? o.province ?? c.constituency.province;
}

function FaceTile({ person, lazy }: { person: Candidate; lazy?: boolean }) {
  const kind = person.currentOffice?.kind;
  return (
    <Link
      href={`/kandidat/${person.slug}`}
      tabIndex={-1}
      className="group relative block aspect-[4/5] overflow-hidden rounded-[18px] border border-line bg-gradient-to-b from-mist to-brand-200"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={person.photoUrl || createInitialAvatar(person.name)}
        alt=""
        loading={lazy ? "lazy" : "eager"}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 group-hover:scale-[1.04]"
      />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-3 pb-3 pt-10">
        {kind && (
          <span className="mb-1 inline-block rounded-full bg-white/90 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-ink">
            {OFFICE_KIND_LABELS[kind]}
          </span>
        )}
        <p className="truncate text-[12.5px] font-semibold leading-tight text-white">{person.name}</p>
        <p className="truncate text-[11px] text-white/70">{regionOf(person)}</p>
      </div>
    </Link>
  );
}

export function FaceWall({ columns }: { columns: Candidate[][] }) {
  return (
    <div aria-hidden className="marquee-pause fade-y relative grid h-full grid-cols-3 gap-3 overflow-hidden">
      {columns.map((col, ci) => (
        <div key={ci} className={ci === 1 ? "-mt-24" : ci === 2 ? "-mt-10" : ""}>
          <div className={`flex flex-col gap-3 ${ci === 1 ? "marquee-y-reverse" : "marquee-y"}`}>
            {[...col, ...col].map((p, i) => (
              <FaceTile key={`${p.id}-${i}`} person={p} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Versi ponsel: satu baris horizontal. */
export function FaceStrip({ people }: { people: Candidate[] }) {
  return (
    <div aria-hidden className="marquee-pause fade-x overflow-hidden">
      <div className="marquee-track flex w-max gap-3">
        {[...people, ...people].map((p, i) => (
          <div key={`${p.id}-${i}`} className="w-[118px] shrink-0">
            <FaceTile person={p} lazy />
          </div>
        ))}
      </div>
    </div>
  );
}

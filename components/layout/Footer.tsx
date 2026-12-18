import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";

const columns = [
  {
    title: "Direktori",
    links: [
      { label: "Semua pejabat & kandidat", href: "/kandidat" },
      { label: "Gubernur", href: "/kandidat?jabatan=gubernur" },
      { label: "Bupati", href: "/kandidat?jabatan=bupati" },
      { label: "Wali kota", href: "/kandidat?jabatan=wali_kota" },
      { label: "Anggota DPR RI", href: "/kandidat?jabatan=anggota_dpr" },
    ],
  },
  {
    title: "Alat",
    links: [
      { label: "Tanya asisten", href: "/asisten" },
      { label: "Bandingkan kandidat", href: "/bandingkan" },
      { label: "Partai politik", href: "/partai" },
      { label: "Kuis literasi", href: "/quiz" },
    ],
  },
  {
    title: "Belajar",
    links: [
      { label: "Isu strategis", href: "/isu" },
      { label: "Panduan pemilu", href: "/pemilu-101" },
      { label: "Artikel & glosarium", href: "/literasi" },
      { label: "Panel Admin", href: "/admin" },
    ],
  },
];

const references = [
  { label: "KPU RI", href: "https://www.kpu.go.id" },
  { label: "DPR RI", href: "https://www.dpr.go.id" },
  { label: "Wikipedia ID", href: "https://id.wikipedia.org" },
];

export const Footer: React.FC = () => {
  return (
    <footer className="relative mt-auto w-full overflow-hidden bg-ink-glow text-brand-300">
      <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-16 sm:px-6">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_2fr]">
          <div className="space-y-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center rounded-xl bg-cream/95 p-1.5 shadow-sm">
                <Image src="/logo-wakilkita.png" alt="" width={28} height={28} className="h-7 w-auto" />
              </span>
              <span className="font-display text-2xl font-semibold tracking-tight text-cream">WakilKita</span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-brand-300">
              Platform literasi politik untuk menelusuri rekam jejak pejabat dan kandidat —
              netral, bersumber, dan terbuka untuk diperiksa ulang.
            </p>
            <div className="flex flex-wrap gap-2">
              {references.map((ref) => (
                <a
                  key={ref.href}
                  href={ref.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-white/10 px-3 py-1 text-xs text-brand-200 transition-colors hover:border-white/25 hover:text-cream"
                >
                  {ref.label}
                  <ArrowUpRight className="h-3 w-3" aria-hidden />
                </a>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {columns.map((col) => (
              <div key={col.title} className="space-y-4">
                <h4 className="eyebrow text-signal/80">{col.title}</h4>
                <ul className="space-y-2.5 text-sm">
                  {col.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="text-brand-300 transition-colors hover:text-cream">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <p
          aria-hidden
          className="pointer-events-none mt-16 select-none font-display text-[22vw] font-semibold leading-[0.8] tracking-tighter text-white/[0.04] sm:text-[15vw] lg:text-[12rem]"
        >
          WakilKita
        </p>

        <div className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-brand-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 WakilKita · Mitschess · Literasi UNEJ</p>
          <p>Tidak berafiliasi dengan partai atau kandidat mana pun.</p>
        </div>
      </div>
    </footer>
  );
};

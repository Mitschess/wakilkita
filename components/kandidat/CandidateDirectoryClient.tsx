"use client";

import React, { Suspense, useCallback, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Landmark, Map as MapIcon, MapPin, SearchX, SlidersHorizontal, X } from "lucide-react";
import type { Candidate } from "@/lib/types";
import { OFFICE_KIND_LABELS } from "@/lib/data/officials";
import { getCandidateCountsByProvince } from "@/lib/map/province-stats";
import { CandidateCard } from "@/components/candidate/CandidateCard";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import {
  Container,
  EmptyState,
  PageHeader,
  Pagination,
  SearchField,
  Tabs,
  buttonClass,
  cx,
} from "@/components/ui/kit";

const IndonesiaMap = dynamic(() => import("@/components/map/IndonesiaMap"), {
  ssr: false,
  loading: () => <div className="h-[240px] animate-pulse rounded-2xl bg-mist/60 sm:h-[340px]" />,
});

const CARDS_PER_PAGE = 16;
type Office = "all" | keyof typeof OFFICE_KIND_LABELS;
type Filters = { q: string; party: string; province: string; office: Office; type: string };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ");

const URL_KEYS: Record<Exclude<keyof Filters, "q">, string> = {
  party: "partai",
  province: "provinsi",
  office: "jabatan",
  type: "type",
};

function DirectoryContent({ candidates }: { candidates: Candidate[] }) {
  const searchParams = useSearchParams();
  const gridRef = useRef<HTMLDivElement>(null);

  const provinceCounts = useMemo(() => getCandidateCountsByProvince(candidates), [candidates]);
  const officeCounts = useMemo(
    () =>
      candidates.reduce<Record<string, number>>(
        (acc, c) => {
          if (c.currentOffice) acc[c.currentOffice.kind] = (acc[c.currentOffice.kind] ?? 0) + 1;
          return acc;
        },
        { all: candidates.length },
      ),
    [candidates],
  );
  const partyOptions = useMemo(
    () => [
      { value: "all", label: "Semua partai" },
      ...Array.from(new Set(candidates.map((c) => c.party.shortName)))
        .sort((a, b) => a.localeCompare(b, "id"))
        .map((p) => ({ value: p, label: p })),
    ],
    [candidates],
  );
  const provinceOptions = useMemo(
    () => [
      { value: "all", label: "Semua provinsi" },
      ...Array.from(new Set(candidates.map((c) => c.constituency.province)))
        .sort((a, b) => a.localeCompare(b, "id"))
        .map((p) => ({ value: p, label: p })),
    ],
    [candidates],
  );
  const typeOptions = useMemo(
    () => [
      { value: "all", label: "Semua pemilu" },
      ...Array.from(new Set(candidates.map((c) => c.election.type))).map((t) => ({ value: t, label: t })),
    ],
    [candidates],
  );
  const officeTabs = useMemo(
    () => [
      { id: "all" as Office, label: "Semua", count: officeCounts.all },
      ...(Object.keys(OFFICE_KIND_LABELS) as (keyof typeof OFFICE_KIND_LABELS)[]).map((kind) => ({
        id: kind as Office,
        label: OFFICE_KIND_LABELS[kind],
        count: officeCounts[kind] ?? 0,
      })),
    ],
    [officeCounts],
  );

  const [filters, setFilters] = useState<Filters>(() => ({
    q: searchParams.get("q") ?? "",
    party: searchParams.get("partai") ?? "all",
    province: searchParams.get("provinsi") ?? "all",
    office: (searchParams.get("jabatan") as Office) ?? "all",
    type: searchParams.get("type") ?? "all",
  }));
  const [page, setPage] = useState(1);
  const [showMap, setShowMap] = useState(false);

  const update = useCallback(
    (patch: Partial<Filters>) => {
      const next = { ...filters, ...patch };
      setFilters(next);
      setPage(1);
      const params = new URLSearchParams(searchParams.toString());
      (Object.keys(URL_KEYS) as (keyof typeof URL_KEYS)[]).forEach((key) => {
        if (next[key] === "all") params.delete(URL_KEYS[key]);
        else params.set(URL_KEYS[key], next[key]);
      });
      if (next.q.trim()) params.set("q", next.q.trim());
      else params.delete("q");
      const qs = params.toString();
      window.history.replaceState(null, "", qs ? `/kandidat?${qs}` : "/kandidat");
    },
    [filters, searchParams],
  );

  const results = useMemo(() => {
    const words = norm(filters.q).split(" ").filter(Boolean);
    return candidates.filter((c) => {
      if (filters.party !== "all" && c.party.shortName !== filters.party) return false;
      if (filters.province !== "all" && c.constituency.province !== filters.province) return false;
      if (filters.type !== "all" && c.election.type !== filters.type) return false;
      if (filters.office !== "all" && c.currentOffice?.kind !== filters.office) return false;
      if (words.length) {
        const hay = norm(
          `${c.name} ${c.party.name} ${c.party.shortName} ${c.constituency.name} ${c.constituency.province} ${c.currentOffice?.title ?? ""}`,
        );
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    });
  }, [candidates, filters]);

  const totalPages = Math.max(1, Math.ceil(results.length / CARDS_PER_PAGE));
  const current = Math.min(page, totalPages);
  const visible = results.slice((current - 1) * CARDS_PER_PAGE, current * CARDS_PER_PAGE);
  const from = results.length ? (current - 1) * CARDS_PER_PAGE + 1 : 0;
  const to = Math.min(current * CARDS_PER_PAGE, results.length);

  const activeChips = [
    filters.q.trim() && { key: "q" as const, label: `“${filters.q.trim()}”`, reset: { q: "" } },
    filters.party !== "all" && { key: "party" as const, label: filters.party, reset: { party: "all" } },
    filters.province !== "all" && { key: "province" as const, label: filters.province, reset: { province: "all" } },
    filters.type !== "all" && { key: "type" as const, label: filters.type, reset: { type: "all" } },
  ].filter(Boolean) as { key: string; label: string; reset: Partial<Filters> }[];

  const resetAll = () => update({ q: "", party: "all", province: "all", office: "all", type: "all" });

  const goTo = (p: number) => {
    setPage(p);
    gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Beranda", href: "/" }, { label: "Direktori" }]}
        eyebrow="Direktori publik"
        title="Pejabat & kandidat"
        description={
          <>
            {candidates.length.toLocaleString("id-ID")} profil gubernur, bupati, wali kota, dan anggota DPR RI
            masa jabatan 2024–2029. Cari nama, saring per partai atau wilayah, atau telusuri lewat peta.
          </>
        }
      >
        <Tabs items={officeTabs} value={filters.office} onChange={(office) => update({ office })} />
      </PageHeader>

      <Container className="space-y-6 py-8">
        <div className="sticky top-[76px] z-20 rounded-[26px] border border-line bg-white/90 p-2 shadow-[0_18px_40px_-30px_rgba(18,19,23,0.45)] backdrop-blur-xl">
          <div className="flex flex-col gap-2 lg:flex-row">
            <SearchField
              value={filters.q}
              onChange={(q) => update({ q })}
              placeholder="Cari nama, jabatan, kabupaten/kota, atau dapil"
              className="flex-1"
            />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] lg:flex">
              <SearchableSelect
                label="Partai"
                hideLabel
                icon={<Landmark className="h-4 w-4" />}
                value={filters.party}
                onChange={(party) => update({ party })}
                options={partyOptions}
                searchPlaceholder="Cari partai…"
                className="lg:w-[170px]"
              />
              <SearchableSelect
                label="Provinsi"
                hideLabel
                icon={<MapPin className="h-4 w-4" />}
                value={filters.province}
                onChange={(province) => update({ province })}
                options={provinceOptions}
                searchPlaceholder="Cari provinsi…"
                className="lg:w-[190px]"
              />
              <SearchableSelect
                label="Jenis pemilu"
                hideLabel
                icon={<SlidersHorizontal className="h-4 w-4" />}
                value={filters.type}
                onChange={(type) => update({ type })}
                options={typeOptions}
                searchPlaceholder="Cari…"
                className="lg:w-[170px]"
              />
              <button
                type="button"
                onClick={() => setShowMap((v) => !v)}
                aria-pressed={showMap}
                className={cx(
                  "inline-flex h-12 items-center justify-center gap-2 rounded-full border px-4 text-[14px] font-medium transition-colors",
                  showMap ? "border-brand-800 bg-brand-800 text-cream" : "border-line bg-white text-ink hover:border-ink",
                )}
              >
                <MapIcon className="h-4 w-4" /> Peta
              </button>
            </div>
          </div>
        </div>

        {showMap && (
          <section className="rounded-[26px] border border-line bg-white p-3 animate-fade-in sm:p-4">
            <div className="flex flex-wrap items-end justify-between gap-3 px-2 pb-3 pt-1">
              <div>
                <p className="eyebrow text-ink-muted">Telusuri wilayah</p>
                <h2 className="mt-1 font-display text-[24px] font-medium tracking-tight text-ink">
                  {filters.province === "all" ? "Peta Indonesia" : filters.province}
                </h2>
                <p className="text-[13px] text-ink-muted">
                  {filters.province === "all"
                    ? "Klik provinsi untuk menyaring daftar. Warna lebih pekat berarti lebih banyak profil."
                    : `${provinceCounts[filters.province] ?? 0} profil dari provinsi ini.`}
                </p>
              </div>
              {filters.province !== "all" && (
                <button type="button" onClick={() => update({ province: "all" })} className={buttonClass.outline}>
                  Semua provinsi
                </button>
              )}
            </div>
            <IndonesiaMap
              selectedProvince={filters.province === "all" ? null : filters.province}
              provinceCounts={provinceCounts}
              onProvinceSelect={(p) => update({ province: p ?? "all" })}
              className="overflow-hidden rounded-2xl border border-line bg-cream"
            />
          </section>
        )}

        <div ref={gridRef} className="flex scroll-mt-40 flex-wrap items-center justify-between gap-3">
          <p className="text-[13.5px] text-ink-muted">
            {results.length ? (
              <>
                Menampilkan <strong className="font-semibold text-ink">{from}–{to}</strong> dari{" "}
                <strong className="font-semibold text-ink">{results.length.toLocaleString("id-ID")}</strong> profil
              </>
            ) : (
              "Tidak ada profil yang cocok"
            )}
          </p>
          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => update(chip.reset)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gold-50 px-3 py-1.5 text-[12.5px] font-medium text-sage transition-colors hover:bg-gold-100"
                >
                  {chip.label}
                  <X className="h-3.5 w-3.5" />
                </button>
              ))}
              <button type="button" onClick={resetAll} className="text-[12.5px] font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline">
                Reset
              </button>
            </div>
          )}
        </div>

        {results.length > 0 ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
              {visible.map((candidate) => (
                <CandidateCard key={candidate.id} candidate={candidate} />
              ))}
            </div>
            <div className="pt-4">
              <Pagination page={current} totalPages={totalPages} onChange={goTo} />
            </div>
          </>
        ) : (
          <EmptyState
            icon={<SearchX className="h-5 w-5" />}
            title="Profil tidak ditemukan"
            description="Periksa ejaan kata kunci, atau longgarkan filter partai, wilayah, dan jabatan."
            action={
              <button type="button" onClick={resetAll} className={buttonClass.primary}>
                Tampilkan semua profil
              </button>
            }
          />
        )}
      </Container>
    </>
  );
}

export function CandidateDirectoryClient({ candidates }: { candidates: Candidate[] }) {
  return (
    <div className="min-h-screen pb-16">
      <Suspense fallback={<div className="p-10 text-center text-[13px] text-ink-muted">Memuat direktori…</div>}>
        <DirectoryContent candidates={candidates} />
      </Suspense>
    </div>
  );
}

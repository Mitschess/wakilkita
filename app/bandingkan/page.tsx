"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Plus, SearchX, X } from "lucide-react";
import { mockCandidates } from "@/lib/data/candidates";
import { OFFICE_KIND_LABELS } from "@/lib/data/officials";
import type { Candidate } from "@/lib/types";
import { useCompare } from "@/lib/context/CompareContext";
import { avatarFallback, createInitialAvatar } from "@/lib/avatar";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { StatusPill } from "@/components/ui/StatusPill";
import { Card, Container, EmptyState, PageHeader, SearchField, Tabs, buttonClass, cx } from "@/components/ui/kit";

const MAX = 4;
const PAGE = 24;
type Office = "all" | keyof typeof OFFICE_KIND_LABELS;

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ");
const byId = new Map(mockCandidates.map((c) => [c.id, c]));

function Avatar({ c, className }: { c: Candidate; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={c.photoUrl || createInitialAvatar(c.name)}
      onError={avatarFallback(c.name)}
      alt=""
      loading="lazy"
      className={cx("bg-mist object-cover object-top", className)}
    />
  );
}

function roleOf(c: Candidate) {
  const o = c.currentOffice;
  if (!o) return `${c.election.name} · ${c.constituency.name}`;
  return o.kind === "anggota_dpr" ? `Anggota DPR RI · ${o.region}` : `${o.acting ? "Plt. " : ""}${o.title}`;
}

// ------------------------------------------------------------------ pilih

function SelectionView() {
  const router = useRouter();
  const { selectedIds, selectedCandidates, toggleCandidate, isSelected, clearAll } = useCompare();
  const [query, setQuery] = useState("");
  const [office, setOffice] = useState<Office>("all");
  const [limit, setLimit] = useState(PAGE);

  const results = useMemo(() => {
    const words = norm(query).split(" ").filter(Boolean);
    return mockCandidates.filter((c) => {
      if (office !== "all" && c.currentOffice?.kind !== office) return false;
      if (!words.length) return true;
      const hay = norm(`${c.name} ${c.party.shortName} ${c.party.name} ${c.currentOffice?.title ?? ""} ${c.constituency.name} ${c.constituency.province}`);
      return words.every((w) => hay.includes(w));
    });
  }, [query, office]);

  const officeTabs = [
    { id: "all" as Office, label: "Semua" },
    ...(Object.keys(OFFICE_KIND_LABELS) as (keyof typeof OFFICE_KIND_LABELS)[]).map((k) => ({ id: k as Office, label: OFFICE_KIND_LABELS[k] })),
  ];
  const ready = selectedIds.length >= 2;
  const start = () => router.push(`/bandingkan?${selectedIds.map((id, i) => `c${i + 1}=${id}`).join("&")}`);

  return (
    <Container className="space-y-8 py-8">
      {/* Baki pilihan */}
      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: MAX }).map((_, i) => {
            const c = selectedCandidates[i];
            return c ? (
              <div key={c.id} className="group relative flex items-center gap-3 rounded-2xl border border-line bg-cream/60 p-2.5 pr-9">
                <Avatar c={c} className="h-12 w-12 shrink-0 rounded-xl" />
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-ink">{c.name}</p>
                  <p className="truncate text-[12px] text-ink-muted">{c.party.shortName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleCandidate(c.id)}
                  aria-label={`Hapus ${c.name}`}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-white hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div
                key={`slot-${i}`}
                className="flex items-center gap-3 rounded-2xl border border-dashed border-line-strong p-2.5 text-[13px] text-ink-muted"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface-sunken font-mono text-[12px]">{i + 1}</span>
                {i < 2 ? "Wajib dipilih" : "Opsional"}
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-[13.5px] text-ink-soft">
            {ready ? (
              <>
                <strong className="font-semibold text-ink">{selectedIds.length}</strong> profil siap dibandingkan.
              </>
            ) : (
              `Pilih ${2 - selectedIds.length} profil lagi untuk mulai.`
            )}
          </p>
          <div className="flex gap-2">
            {selectedIds.length > 0 && (
              <button type="button" onClick={clearAll} className={buttonClass.ghost}>
                Kosongkan
              </button>
            )}
            <button type="button" disabled={!ready} onClick={start} className={buttonClass.primary}>
              Bandingkan sekarang <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </Card>

      {/* Pencarian */}
      <div className="space-y-4">
        <SearchField
          value={query}
          onChange={(q) => {
            setQuery(q);
            setLimit(PAGE);
          }}
          placeholder="Cari nama, partai, jabatan, kabupaten/kota, atau dapil"
        />
        <Tabs
          items={officeTabs}
          value={office}
          onChange={(o) => {
            setOffice(o);
            setLimit(PAGE);
          }}
        />
      </div>

      {results.length > 0 ? (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {results.slice(0, limit).map((c) => {
              const active = isSelected(c.id);
              const full = !active && selectedIds.length >= MAX;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => toggleCandidate(c.id)}
                    disabled={full}
                    aria-pressed={active}
                    className={cx(
                      "flex w-full items-center gap-3 rounded-2xl border bg-white p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50",
                      active ? "border-sage ring-2 ring-sage/25" : "border-line hover:border-line-strong",
                    )}
                  >
                    <Avatar c={c} className="h-14 w-14 shrink-0 rounded-xl" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-ink">{c.name}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-muted">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.party.color }} />
                        <span className="truncate">
                          {c.party.shortName} · {roleOf(c)}
                        </span>
                      </span>
                    </span>
                    <span
                      className={cx(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors",
                        active ? "border-sage bg-sage text-white" : "border-line text-ink",
                      )}
                    >
                      {active ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {results.length > limit && (
            <div className="flex justify-center">
              <button type="button" onClick={() => setLimit((l) => l + PAGE)} className={buttonClass.outline}>
                Tampilkan lebih banyak
                <span className="font-mono text-[11px] text-ink-muted">{(results.length - limit).toLocaleString("id-ID")}</span>
              </button>
            </div>
          )}
        </>
      ) : (
        <EmptyState icon={<SearchX className="h-5 w-5" />} title="Tidak ada profil yang cocok" description="Coba kata kunci lain atau pilih jabatan yang berbeda." />
      )}
    </Container>
  );
}

// ------------------------------------------------------------------ banding

function List({ items, empty = "—" }: { items: string[]; empty?: string }) {
  if (!items.length) return <span className="text-ink-muted">{empty}</span>;
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-line-strong" />
          {item}
        </li>
      ))}
    </ul>
  );
}

function ComparisonView({ people }: { people: Candidate[] }) {
  const router = useRouter();
  const { replaceAll } = useCompare();

  const edit = () => {
    replaceAll(people.map((p) => p.id));
    router.push("/bandingkan");
  };
  const remove = (id: string) => {
    const rest = people.filter((p) => p.id !== id);
    if (rest.length < 2) {
      replaceAll(rest.map((p) => p.id));
      router.push("/bandingkan");
    } else {
      router.replace(`/bandingkan?${rest.map((p, i) => `c${i + 1}=${p.id}`).join("&")}`);
    }
  };

  const rows: { label: string; show: boolean; render: (c: Candidate) => React.ReactNode }[] = [
    {
      label: "Jabatan",
      show: true,
      render: (c) => (
        <div>
          <p className="font-semibold text-ink">{c.currentOffice ? `${c.currentOffice.acting ? "Plt. " : ""}${c.currentOffice.title}` : c.election.name}</p>
          <p className="mt-0.5 text-ink-muted">{c.currentOffice?.region ?? c.constituency.name}</p>
        </div>
      ),
    },
    {
      label: "Partai",
      show: true,
      render: (c) => (
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.party.color }} />
          {c.party.name}
        </span>
      ),
    },
    {
      label: "Masa jabatan",
      show: people.some((c) => c.currentOffice?.startDate),
      render: (c) =>
        c.currentOffice?.startDate ? (
          <span className="font-mono text-[12.5px]">
            {c.currentOffice.startDate.slice(0, 4)}–{c.currentOffice.endDate?.slice(0, 4) ?? "…"}
          </span>
        ) : (
          "—"
        ),
    },
    {
      label: "Suara Pemilu 2024",
      show: people.some((c) => c.currentOffice?.votes),
      render: (c) => (c.currentOffice?.votes ? <span className="font-display text-[20px] text-ink">{c.currentOffice.votes.toLocaleString("id-ID")}</span> : "—"),
    },
    { label: "Pendidikan", show: people.some((c) => c.education.length), render: (c) => <List items={c.education} /> },
    {
      label: "Karier",
      show: people.some((c) => c.occupation.length),
      render: (c) => <List items={Array.from(new Set([...c.occupation, ...c.publicPositions])).slice(0, 5)} />,
    },
    {
      label: "Klaim terverifikasi",
      show: people.some((c) => c.claims.length),
      render: (c) => {
        const verified = c.claims.filter((cl) => cl.verificationStatus === "verified").length;
        return c.claims.length ? (
          <div className="space-y-2">
            <p className="font-display text-[20px] text-ink">
              {verified}
              <span className="text-[14px] text-ink-muted">/{c.claims.length}</span>
            </p>
            <ul className="space-y-1.5">
              {c.claims.slice(0, 3).map((cl) => (
                <li key={cl.id} className="flex items-start gap-2">
                  <VerificationBadge status={cl.verificationStatus} size="sm" showLabel={false} />
                  <span className="line-clamp-2">{cl.title}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          "—"
        );
      },
    },
    { label: "Program", show: people.some((c) => c.programs.length), render: (c) => <List items={c.programs.slice(0, 4)} /> },
    {
      label: "Janji politik",
      show: people.some((c) => c.promises.length),
      render: (c) =>
        c.promises.length ? (
          <ul className="space-y-2.5">
            {c.promises.slice(0, 4).map((p) => (
              <li key={p.id} className="space-y-1">
                <p className="line-clamp-2 font-medium text-ink">{p.title}</p>
                <StatusPill status={p.status} size="sm" />
              </li>
            ))}
          </ul>
        ) : (
          "—"
        ),
    },
    {
      label: "Kinerja",
      show: people.some((c) => c.performanceMetrics.length),
      render: (c) =>
        c.performanceMetrics.length ? (
          <dl className="space-y-1.5">
            {c.performanceMetrics.map((pm) => (
              <div key={pm.id} className="flex justify-between gap-3 rounded-xl bg-surface-sunken px-3 py-2">
                <dt className="text-ink-muted">{pm.label}</dt>
                <dd className="font-semibold text-ink">{pm.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <Container className="space-y-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={edit} className={buttonClass.outline}>
          <ArrowLeft className="h-4 w-4" /> Ubah pilihan
        </button>
        <p className="text-[13px] text-ink-muted md:hidden">Geser tabel ke samping untuk melihat semua kolom.</p>
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13.5px] leading-relaxed text-ink-soft">
          <thead>
            <tr className="border-b border-line">
              <th className="sticky left-0 z-10 w-24 bg-white p-3 sm:w-40 sm:p-5" />
              {people.map((c) => (
                <th key={c.id} className="min-w-[200px] p-3 align-top font-normal sm:min-w-[220px] sm:p-5">
                  <div className="relative">
                    <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-line">
                      <Avatar c={c} className="h-full w-full" />
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(c.id)}
                      aria-label={`Hapus ${c.name}`}
                      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-ink shadow-sm hover:bg-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <Link href={`/kandidat/${c.slug}`} className="group mt-3 block">
                    <span className="block font-display text-[19px] font-medium leading-snug text-ink group-hover:text-sage">{c.name}</span>
                    <span className="mt-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-sage">
                      Buka profil <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows
              .filter((r) => r.show)
              .map((row) => (
                <tr key={row.label} className="align-top">
                  <th scope="row" className="sticky left-0 z-10 bg-cream p-3 text-[12px] font-semibold text-ink sm:p-5 sm:text-[12.5px]">
                    {row.label}
                  </th>
                  {people.map((c) => (
                    <td key={c.id} className="p-3 sm:p-5">
                      {row.render(c)}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </Card>
    </Container>
  );
}

function CompareContent() {
  const searchParams = useSearchParams();
  const ids = ["c1", "c2", "c3", "c4"].map((k) => searchParams.get(k)).filter((v): v is string => Boolean(v));
  const people = Array.from(new Set(ids))
    .map((id) => byId.get(id))
    .filter((c): c is Candidate => Boolean(c));
  const comparing = people.length >= 2;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Beranda", href: "/" }, { label: "Bandingkan" }]}
        eyebrow="Bandingkan"
        title={comparing ? "Perbandingan berdampingan" : "Sandingkan hingga empat profil"}
        description={
          comparing
            ? "Jabatan, partai, latar belakang, klaim, janji, dan kinerja — berdampingan, tanpa penilaian."
            : "Pilih 2–4 pejabat atau kandidat. Kamu juga bisa menandai profil dengan tombol + di direktori."
        }
      />
      {comparing ? <ComparisonView people={people} /> : <SelectionView />}
    </>
  );
}

export default function CandidateComparisonPage() {
  return (
    <div className="min-h-screen pb-16">
      <Suspense fallback={<div className="p-10 text-center text-[13px] text-ink-muted">Memuat perbandingan…</div>}>
        <CompareContent />
      </Suspense>
    </div>
  );
}

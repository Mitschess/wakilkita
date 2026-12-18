"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpenText,
  Briefcase,
  Check,
  Flag,
  GraduationCap,
  Info,
  MapPin,
  Plus,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type { Candidate } from "@/lib/types";
import { OFFICE_KIND_LABELS } from "@/lib/data/officials";
import { avatarFallback, createInitialAvatar } from "@/lib/avatar";
import { useCompare } from "@/lib/context/CompareContext";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { StatusPill } from "@/components/ui/StatusPill";
import { SourceCitation } from "@/components/ui/SourceCitation";
import { Card, Container, Crumbs, EmptyState, PartyMark, Tabs, buttonClass, cx } from "@/components/ui/kit";

type TabId = "overview" | "timeline" | "stances" | "programs" | "promises" | "performance" | "sources";

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m) return iso;
  return d ? `${d} ${MONTHS[m - 1]} ${y}` : `${MONTHS[m - 1]} ${y}`;
}

function SectionCard({
  title,
  eyebrow,
  action,
  children,
  className,
}: {
  title: string;
  eyebrow?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card as="section" className={cx("p-6 sm:p-7", className)}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          {eyebrow && <p className="eyebrow text-ink-muted">{eyebrow}</p>}
          <h2 className="font-display text-[22px] font-medium leading-tight tracking-tight text-ink">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export function CandidateProfile({ candidate, partyHref }: { candidate: Candidate; partyHref: string }) {
  const { toggleCandidate, isSelected } = useCompare();
  const [tab, setTab] = useState<TabId>("overview");
  const [reportOpen, setReportOpen] = useState(false);

  const office = candidate.currentOffice;
  const selected = isSelected(candidate.id);
  const stances = candidate.issueStances ?? [];

  const allSources = useMemo(
    () =>
      Array.from(
        new Map(
          [
            ...candidate.claims.flatMap((c) => c.sources),
            ...candidate.promises.map((p) => p.source),
            ...candidate.promises.flatMap((p) => p.evidences.map((e) => e.source)),
            ...candidate.timeline.flatMap((t) => t.sources),
            ...candidate.performanceMetrics.map((pm) => pm.source),
          ].map((item) => [item.id, item]),
        ).values(),
      ),
    [candidate],
  );

  const tabs = (
    [
      { id: "overview", label: "Ikhtisar" },
      { id: "timeline", label: "Rekam jejak", count: candidate.timeline.length },
      { id: "stances", label: "Sikap isu", count: stances.length },
      { id: "programs", label: "Program", count: candidate.programs.length },
      { id: "promises", label: "Janji", count: candidate.promises.length },
      { id: "performance", label: "Kinerja", count: candidate.performanceMetrics.length },
      { id: "sources", label: "Sumber", count: allSources.length },
    ] as { id: TabId; label: string; count?: number }[]
  ).filter((t) => t.count === undefined || t.count > 0);

  const deputyLabel =
    office?.kind === "presiden"
      ? "Wakil presiden"
      : office?.kind === "gubernur"
        ? "Wakil gubernur"
        : office?.kind === "bupati"
          ? "Wakil bupati"
          : "Wakil wali kota";
  const facts = (
    office
      ? [
          office.kind === "anggota_dpr"
            ? { label: "Daerah pemilihan", value: office.region }
            : { label: "Wilayah", value: office.region },
          { label: "Provinsi", value: office.province },
          office.startDate && { label: "Mulai menjabat", value: formatDate(office.startDate) },
          office.endDate && { label: "Akhir masa jabatan", value: formatDate(office.endDate) },
          office.deputy && { label: deputyLabel, value: office.deputy },
          office.commission && { label: "Alat kelengkapan", value: office.commission },
          office.votes && { label: "Suara Pemilu 2024", value: office.votes.toLocaleString("id-ID") },
          office.replacing?.length && {
            label: "Pergantian antarwaktu",
            value: `Menggantikan ${office.replacing[office.replacing.length - 1]}`,
          },
        ]
      : [
          { label: "Pemilu", value: `${candidate.election.name}` },
          { label: "Daerah pemilihan", value: candidate.constituency.name },
          { label: "Provinsi", value: candidate.constituency.province },
        ]
  ).filter((f): f is { label: string; value: string } => Boolean(f));

  const verifiedClaims = candidate.claims.filter((c) => c.verificationStatus === "verified").length;
  const headline = office
    ? `${office.acting ? "Plt. " : ""}${office.title}${office.kind === "anggota_dpr" ? ` · ${office.region}` : ""}`
    : `${candidate.election.name} · ${candidate.constituency.name}`;
  const askHref = `/asisten?q=${encodeURIComponent(`Siapa ${candidate.name}?`)}`;
  const background = [
    { title: "Pendidikan", icon: GraduationCap, items: candidate.education },
    { title: "Karier & jabatan", icon: Briefcase, items: Array.from(new Set([...candidate.occupation, ...candidate.publicPositions])) },
    { title: "Organisasi", icon: Users, items: candidate.organizations },
  ].filter((b) => b.items.length > 0);

  return (
    <>
      {/* ====================================== MASTHEAD */}
      <header className="relative -mt-[68px] overflow-hidden border-b border-line bg-white pt-[68px]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-grid opacity-70 [mask-image:radial-gradient(ellipse_60%_90%_at_100%_0%,black,transparent_70%)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full opacity-[0.16] blur-3xl"
          style={{ backgroundColor: candidate.party.color }}
        />
        <Container className="relative pt-8">
          <Crumbs
            items={[
              { label: "Beranda", href: "/" },
              { label: "Direktori", href: "/kandidat" },
              { label: candidate.name },
            ]}
          />

          <div className="mt-7 grid gap-8 pb-8 sm:grid-cols-[200px_1fr] lg:grid-cols-[240px_1fr] lg:items-end">
            <div className="relative w-[180px] sm:w-auto">
              <div className="aspect-[4/5] overflow-hidden rounded-[28px] border border-line bg-mist shadow-[0_30px_60px_-30px_rgba(18,19,23,0.45)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={candidate.photoUrl || createInitialAvatar(candidate.name)}
                  onError={avatarFallback(candidate.name)}
                  alt={candidate.name}
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <Link
                href={partyHref}
                title={candidate.party.name}
                className="absolute -bottom-3 -right-3 rounded-2xl border border-line bg-white p-1 shadow-lg transition-transform hover:scale-105"
              >
                <PartyMark
                  logoUrl={candidate.party.logoUrl}
                  shortName={candidate.party.shortName}
                  color={candidate.party.color}
                  size={52}
                />
              </Link>
            </div>

            <div className="min-w-0 space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-brand-800 px-3 py-1 text-[12px] font-semibold text-cream">
                  {office ? `${office.acting ? "Plt. " : ""}${OFFICE_KIND_LABELS[office.kind]}` : candidate.election.type}
                </span>
                <Link
                  href={partyHref}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-[12px] font-medium text-ink-soft transition-colors hover:border-ink hover:text-ink"
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: candidate.party.color }} />
                  {candidate.party.name}
                </Link>
                <span className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1 text-[12px] text-ink-soft">
                  <MapPin className="h-3.5 w-3.5" />
                  {office?.province ?? candidate.constituency.province}
                </span>
                {candidate.profileDepth !== "directory" && (
                  <span className="rounded-full bg-gold-50 px-3 py-1 text-[12px] font-semibold text-sage">Profil lengkap</span>
                )}
              </div>

              <div>
                <h1 className="font-display text-[38px] font-medium leading-[1.02] tracking-tight text-ink sm:text-[52px] lg:text-[60px]">
                  {candidate.name}
                </h1>
                <p className="mt-2 text-[16px] text-ink-soft">{headline}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => toggleCandidate(candidate.id, candidate)}
                  aria-pressed={selected}
                  className={selected ? buttonClass.accent : buttonClass.primary}
                >
                  {selected ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {selected ? "Di daftar banding" : "Bandingkan"}
                </button>
                <Link href={askHref} className={buttonClass.outline}>
                  <Sparkles className="h-4 w-4 text-sage" /> Tanya asisten
                </Link>
                <button type="button" onClick={() => setReportOpen(true)} className={buttonClass.ghost}>
                  <Flag className="h-4 w-4" /> Laporkan data
                </button>
              </div>
            </div>
          </div>

          {tabs.length > 1 && (
            <div className="border-t border-line pt-3">
              <Tabs variant="underline" items={tabs} value={tab} onChange={setTab} />
            </div>
          )}
        </Container>
      </header>

      {/* ====================================== ISI */}
      <Container className="py-8 sm:py-10">
        <div key={tab} className="animate-fade-in">
          {tab === "overview" && (
            <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
              <div className="min-w-0 space-y-5">
                <SectionCard
                  eyebrow={office ? "Jabatan saat ini" : "Pencalonan"}
                  title={office ? office.title : candidate.election.name}
                  action={
                    office?.acting ? (
                      <span className="rounded-full bg-partial/10 px-3 py-1 text-[12px] font-semibold text-[#8A6414]">
                        Pelaksana tugas
                      </span>
                    ) : undefined
                  }
                >
                  <dl className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
                    {facts.map((fact) => (
                      <div key={fact.label} className="bg-white px-4 py-3.5">
                        <dt className="text-[12px] text-ink-muted">{fact.label}</dt>
                        <dd className="mt-0.5 text-[14.5px] font-semibold text-ink">{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                  {candidate.profileDepth === "directory" && (
                    <p className="mt-4 flex gap-3 rounded-2xl bg-surface-sunken px-4 py-3.5 text-[13px] leading-relaxed text-ink-soft">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                      <span>
                        <strong className="font-semibold text-ink">Profil ringkas.</strong> Data jabatan dihimpun dari
                        direktori pejabat publik (KPU, DPR RI, situs pemda, Wikipedia). Rekam jejak, janji, dan kinerja
                        belum dikurasi — laporkan bila ada perubahan.
                      </span>
                    </p>
                  )}
                </SectionCard>

                <SectionCard title="Biografi">
                  <p className="text-[15px] leading-[1.75] text-ink-soft">{candidate.biography}</p>
                  {candidate.visionMission && (
                    <blockquote className="mt-6 border-l-2 border-sage pl-5">
                      <p className="eyebrow text-sage">Visi &amp; misi</p>
                      <p className="mt-2 font-display text-[19px] italic leading-relaxed text-ink">
                        {candidate.visionMission}
                      </p>
                    </blockquote>
                  )}
                </SectionCard>

                {stances.length > 0 && (
                  <SectionCard
                    title="Sikap terhadap isu strategis"
                    action={
                      <button type="button" onClick={() => setTab("stances")} className="text-[13px] font-semibold text-sage hover:underline">
                        Lihat berita pendukung →
                      </button>
                    }
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      {stances.map((st) => (
                        <div key={st.id} className="rounded-2xl border border-line bg-cream/60 p-4">
                          <p className="text-[11.5px] font-semibold text-sage">{st.category}</p>
                          <h3 className="mt-1 text-[14.5px] font-semibold text-ink">{st.issueTitle}</h3>
                          <span className="mt-2 inline-block rounded-full bg-brand-800 px-2.5 py-0.5 text-[11.5px] font-medium text-cream">
                            {st.stance}
                          </span>
                          <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-ink-soft">{st.description}</p>
                        </div>
                      ))}
                    </div>
                  </SectionCard>
                )}

                {candidate.claims.length > 0 && (
                  <SectionCard
                    title="Klaim rekam jejak"
                    action={
                      <span className="text-[13px] text-ink-muted">
                        {verifiedClaims} dari {candidate.claims.length} terverifikasi
                      </span>
                    }
                  >
                    <ul className="divide-y divide-line">
                      {candidate.claims.map((claim) => (
                        <li key={claim.id} className="space-y-2.5 py-4 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h3 className="text-[15px] font-semibold text-ink">{claim.title}</h3>
                            <VerificationBadge status={claim.verificationStatus} />
                          </div>
                          <p className="text-[14px] leading-relaxed text-ink-soft">{claim.description}</p>
                          {claim.verificationNote && (
                            <p className="rounded-xl bg-partial/10 px-3.5 py-2.5 text-[13px] text-[#6B4E10]">
                              <strong className="font-semibold">Catatan: </strong>
                              {claim.verificationNote}
                            </p>
                          )}
                          <SourceCitation sources={claim.sources} compact />
                        </li>
                      ))}
                    </ul>
                  </SectionCard>
                )}
              </div>

              <aside className="space-y-5">
                {candidate.claims.length > 0 && (
                  <Card className="grid grid-cols-3 divide-x divide-line">
                    {[
                      { label: "Klaim terverifikasi", value: `${verifiedClaims}/${candidate.claims.length}` },
                      { label: "Janji", value: candidate.promises.length },
                      { label: "Rekam jejak", value: candidate.timeline.length },
                    ].map((s) => (
                      <div key={s.label} className="px-4 py-4">
                        <p className="font-display text-[26px] font-medium leading-none text-ink tabular-nums">{s.value}</p>
                        <p className="mt-1.5 text-[11.5px] leading-snug text-ink-muted">{s.label}</p>
                      </div>
                    ))}
                  </Card>
                )}

                {background.length > 0 ? (
                  <Card className="divide-y divide-line">
                    {background.map((b) => (
                      <div key={b.title} className="p-5">
                        <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                          <b.icon className="h-4 w-4 text-sage" /> {b.title}
                        </h3>
                        <ul className="mt-3 space-y-2">
                          {b.items.map((item) => (
                            <li key={item} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ink-soft">
                              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-line-strong" />
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </Card>
                ) : (
                  <Card className="p-5">
                    <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                      <BookOpenText className="h-4 w-4 text-sage" /> Latar belakang
                    </h3>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-ink-muted">
                      Riwayat pendidikan, karier, dan organisasi belum dihimpun untuk profil ini.
                    </p>
                    <Link href={askHref} className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-sage hover:underline">
                      Cari ringkasan di Wikipedia lewat asisten <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </Card>
                )}

                <Card className="p-5">
                  <p className="text-[12px] text-ink-muted">Terakhir diperbarui</p>
                  <p className="mt-0.5 text-[14px] font-semibold text-ink">{candidate.updatedAt}</p>
                  <p className="mt-3 text-[12.5px] leading-relaxed text-ink-muted">
                    WakilKita tidak memberi rekomendasi pilihan. Periksa ulang setiap klaim lewat sumbernya.
                  </p>
                </Card>
              </aside>
            </div>
          )}

          {tab === "timeline" && (
            <SectionCard title="Rekam jejak" eyebrow={`${candidate.timeline.length} titik waktu`}>
              <ol className="relative space-y-6 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-line sm:before:left-[95px]">
                {candidate.timeline.map((event) => (
                  <li key={event.id} className="relative grid gap-2 pl-8 sm:grid-cols-[80px_1fr] sm:gap-8 sm:pl-0">
                    <span className="absolute left-0 top-1.5 h-[15px] w-[15px] rounded-full border-[3px] border-white bg-sage ring-1 ring-sage/30 sm:left-[88px]" />
                    <p className="font-display text-[24px] font-medium leading-none text-ink tabular-nums sm:text-right">{event.year}</p>
                    <div className="space-y-2 sm:pl-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[15px] font-semibold text-ink">{event.title}</h3>
                        <VerificationBadge status={event.verificationStatus} size="sm" />
                      </div>
                      <p className="text-[14px] leading-relaxed text-ink-soft">{event.description}</p>
                      <SourceCitation sources={event.sources} compact />
                    </div>
                  </li>
                ))}
              </ol>
            </SectionCard>
          )}

          {tab === "stances" && (
            <div className="space-y-5">
              {stances.map((stance) => (
                <SectionCard
                  key={stance.id}
                  eyebrow={stance.category}
                  title={stance.issueTitle}
                  action={
                    <span className="rounded-full bg-brand-800 px-3 py-1 text-[12px] font-medium text-cream">{stance.stance}</span>
                  }
                >
                  <p className="text-[14.5px] leading-relaxed text-ink-soft">{stance.description}</p>
                  {stance.verifiedNews.length > 0 && (
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      {stance.verifiedNews.map((news) => (
                        <a
                          key={news.id}
                          href={news.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex flex-col rounded-2xl border border-line bg-cream/50 p-4 transition-colors hover:border-sage hover:bg-white"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold text-sage">{news.media}</span>
                            <VerificationBadge status={news.verificationStatus} size="sm" />
                          </div>
                          <h4 className="mt-2 text-[14px] font-semibold leading-snug text-ink group-hover:text-sage">{news.title}</h4>
                          <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-ink-muted">{news.snippet}</p>
                          <span className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11.5px] text-ink-muted">
                            {news.publishedAt}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </span>
                        </a>
                      ))}
                    </div>
                  )}
                </SectionCard>
              ))}
            </div>
          )}

          {tab === "programs" && (
            <ol className="grid gap-3 md:grid-cols-2">
              {candidate.programs.map((prog, idx) => (
                <Card as="li" key={prog} className="flex gap-4 p-5">
                  <span className="font-mono text-[12px] text-sage">{String(idx + 1).padStart(2, "0")}</span>
                  <div>
                    <h3 className="text-[15px] font-semibold leading-snug text-ink">{prog}</h3>
                    <p className="mt-1 text-[12.5px] text-ink-muted">Tercantum dalam dokumen kampanye publik.</p>
                  </div>
                </Card>
              ))}
            </ol>
          )}

          {tab === "promises" && (
            <div className="space-y-4">
              {candidate.promises.map((promise, idx) => (
                <Card as="article" key={promise.id} className="overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-cream/50 px-6 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[12px] text-sage">{String(idx + 1).padStart(2, "0")}</span>
                      <span className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[12px] text-ink-soft">{promise.sector}</span>
                    </div>
                    <StatusPill status={promise.status} />
                  </div>
                  <div className="space-y-4 p-6">
                    <div>
                      <h3 className="font-display text-[21px] font-medium leading-snug text-ink">{promise.title}</h3>
                      <p className="mt-1.5 text-[14px] leading-relaxed text-ink-soft">{promise.description}</p>
                      {promise.target && <p className="mt-2 text-[13px] text-ink-muted">Target: {promise.target}</p>}
                    </div>
                    <div className="space-y-2.5 border-t border-line pt-4">
                      <p className="eyebrow text-ink-muted">Bukti ({promise.evidences.length})</p>
                      {promise.evidences.length > 0 ? (
                        promise.evidences.map((ev) => (
                          <div key={ev.id} className="space-y-1.5 rounded-2xl border border-line p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-[13.5px] font-semibold text-ink">
                                {ev.title} <span className="font-normal text-ink-muted">· {ev.evidenceDate}</span>
                              </p>
                              <VerificationBadge status={ev.verificationStatus} size="sm" />
                            </div>
                            <p className="text-[13px] leading-relaxed text-ink-soft">{ev.description}</p>
                            <SourceCitation sources={[ev.source]} compact />
                          </div>
                        ))
                      ) : (
                        <p className="text-[13px] italic text-ink-muted">Belum ada bukti terverifikasi untuk janji ini.</p>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {tab === "performance" && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {candidate.performanceMetrics.map((metric) => (
                <Card key={metric.id} className="space-y-2 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-medium text-ink-muted">{metric.label}</p>
                    <VerificationBadge status={metric.verificationStatus} size="sm" />
                  </div>
                  <p className="font-display text-[34px] font-medium leading-none tracking-tight text-ink">{metric.value}</p>
                  {metric.description && <p className="text-[13px] leading-relaxed text-ink-soft">{metric.description}</p>}
                  <SourceCitation sources={[metric.source]} compact />
                </Card>
              ))}
            </div>
          )}

          {tab === "sources" &&
            (allSources.length > 0 ? (
              <SectionCard title="Sumber publik" eyebrow={`${allSources.length} dokumen & tautan`}>
                <SourceCitation sources={allSources} />
              </SectionCard>
            ) : (
              <EmptyState title="Belum ada sumber terdaftar" />
            ))}
        </div>
      </Container>

      {reportOpen && <ReportDialog name={candidate.name} onClose={() => setReportOpen(false)} />}
    </>
  );
}

function ReportDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const [sent, setSent] = useState(false);
  const [reason, setReason] = useState("incorrect_info");
  const [details, setDetails] = useState("");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-title"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-900/50 p-4 backdrop-blur-sm animate-fade-in sm:items-center"
      onClick={onClose}
    >
      <div className="w-full max-w-lg rounded-[26px] border border-line bg-white p-6 shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="report-title" className="font-display text-[22px] font-medium text-ink">
              Laporkan data
            </h3>
            <p className="mt-1 text-[13px] text-ink-muted">Profil: {name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-surface-sunken hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {sent ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-verified/10 text-verified">
              <Check className="h-6 w-6" />
            </span>
            <p className="font-display text-[20px] text-ink">Terima kasih!</p>
            <p className="max-w-xs text-[13.5px] text-ink-muted">Laporanmu tercatat dan akan ditinjau tim verifikator.</p>
            <button type="button" onClick={onClose} className={cx(buttonClass.outline, "mt-2")}>
              Tutup
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
            }}
            className="mt-6 space-y-4"
          >
            <fieldset>
              <legend className="mb-2 text-[13px] font-semibold text-ink">Apa yang perlu diperbaiki?</legend>
              <div className="flex flex-wrap gap-2">
                {[
                  ["incorrect_info", "Informasi keliru"],
                  ["outdated", "Data kedaluwarsa"],
                  ["invalid_source", "Sumber tidak valid"],
                  ["misleading", "Konteks menyesatkan"],
                  ["privacy_violation", "Privasi"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setReason(value)}
                    aria-pressed={reason === value}
                    className={cx(
                      "rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                      reason === value ? "border-brand-800 bg-brand-800 text-cream" : "border-line text-ink-soft hover:border-ink",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="report-details" className="mb-2 block text-[13px] font-semibold text-ink">
                Keterangan
              </label>
              <textarea
                id="report-details"
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                required
                placeholder="Jelaskan bagian yang keliru dan sertakan tautan sumber bila ada…"
                className="w-full rounded-2xl border border-line bg-cream/60 p-3.5 text-[14px] text-ink placeholder:text-ink-muted focus:border-sage focus:bg-white focus:outline-none focus:ring-4 focus:ring-sage/15"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className={buttonClass.ghost}>
                Batal
              </button>
              <button type="submit" className={buttonClass.primary}>
                Kirim laporan
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

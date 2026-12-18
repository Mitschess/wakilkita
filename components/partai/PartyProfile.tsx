"use client";

import React, { useState } from "react";
import { Building2, CalendarDays, Globe, Target, UserRound, Users } from "lucide-react";
import type { Party } from "@/lib/data/parties";
import { categoryIcon, categoryLabel, sentimentBadge, sentimentLabel } from "@/lib/party/display";
import { Card, Container, Crumbs, PartyMark, Tabs, cx } from "@/components/ui/kit";

type TabId = "overview" | "visi-misi" | "rekam-jejak" | "pemilu";

export function PartyProfile({ party, officials }: { party: Party; officials: number }) {
  const [tab, setTab] = useState<TabId>("overview");
  const latest = party.electionResults?.[party.electionResults.length - 1];

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "overview", label: "Profil" },
    { id: "visi-misi", label: "Visi & misi" },
    { id: "rekam-jejak", label: "Rekam jejak", count: party.trackRecords.length },
    { id: "pemilu", label: "Hasil pemilu", count: party.electionResults.length },
  ];

  const stats = [
    { label: "Kursi DPR 2024", value: party.dprSeats2024 },
    { label: "Suara 2024", value: latest ? `${latest.percentage.toFixed(2)}%` : "—" },
    { label: "Pejabat terdata", value: officials },
    { label: "Anggota", value: party.memberCount },
  ];

  return (
    <>
      <header className="relative -mt-[68px] overflow-hidden border-b border-line bg-white pt-[68px]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.09]"
          style={{ background: `radial-gradient(ellipse 70% 90% at 100% 0%, ${party.color}, transparent 70%)` }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-grid opacity-60 [mask-image:radial-gradient(ellipse_60%_90%_at_100%_0%,black,transparent_70%)]"
        />
        <Container className="relative pt-8">
          <Crumbs items={[{ label: "Beranda", href: "/" }, { label: "Partai", href: "/partai" }, { label: party.shortName }]} />

          <div className="mt-7 flex flex-col gap-8 pb-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
              <div className="rounded-[28px] border border-line bg-white p-3 shadow-[0_24px_48px_-28px_rgba(18,19,23,0.45)]">
                <PartyMark logoUrl={party.logoUrl} shortName={party.shortName} color={party.color} size={112} />
              </div>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full px-3 py-1 text-[12px] font-semibold text-white" style={{ backgroundColor: party.color }}>
                    {party.shortName}
                  </span>
                  <span className="rounded-full border border-line bg-white px-3 py-1 text-[12px] text-ink-soft">Berdiri {party.founded}</span>
                </div>
                <h1 className="max-w-2xl font-display text-[34px] font-medium leading-[1.04] tracking-tight text-ink sm:text-[48px]">
                  {party.name}
                </h1>
                <p className="text-[15px] text-ink-soft">Ketua umum: {party.chairman}</p>
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-line bg-line sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="bg-white px-5 py-4">
                <dd className="font-display text-[28px] font-medium leading-none tracking-tight text-ink tabular-nums">{s.value}</dd>
                <dt className="mt-1.5 text-[12px] text-ink-muted">{s.label}</dt>
              </div>
            ))}
          </dl>

          <div className="mt-6 border-t border-line pt-3">
            <Tabs variant="underline" items={tabs} value={tab} onChange={setTab} />
          </div>
        </Container>
      </header>

      <Container className="py-8 sm:py-10">
        <div key={tab} className="animate-fade-in">
          {tab === "overview" && (
            <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
              <div className="space-y-5">
                <Card className="p-6 sm:p-7">
                  <h2 className="font-display text-[22px] font-medium text-ink">Tentang partai</h2>
                  <p className="mt-3 text-[15px] leading-[1.75] text-ink-soft">{party.description}</p>
                </Card>
                <Card className="p-6 sm:p-7">
                  <h2 className="font-display text-[22px] font-medium text-ink">Program kerja utama</h2>
                  <ol className="mt-4 grid gap-3 sm:grid-cols-2">
                    {party.keyPrograms.map((prog, i) => (
                      <li key={prog} className="flex gap-3 rounded-2xl border border-line bg-cream/50 p-4 text-[14px] leading-snug text-ink">
                        <span className="font-mono text-[12px]" style={{ color: party.color }}>
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        {prog}
                      </li>
                    ))}
                  </ol>
                </Card>
              </div>
              <aside className="space-y-5">
                <Card className="divide-y divide-line">
                  {[
                    { icon: UserRound, label: "Ketua umum", value: party.chairman },
                    { icon: CalendarDays, label: "Berdiri", value: String(party.founded) },
                    { icon: Users, label: "Jumlah anggota", value: party.memberCount },
                    { icon: Building2, label: "Kantor pusat", value: party.headOffice },
                  ].map((row) => (
                    <div key={row.label} className="flex gap-3 p-5">
                      <row.icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                      <div>
                        <p className="text-[12px] text-ink-muted">{row.label}</p>
                        <p className="mt-0.5 text-[14px] font-medium leading-snug text-ink">{row.value}</p>
                      </div>
                    </div>
                  ))}
                  {party.website && (
                    <a
                      href={party.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 p-5 text-[14px] font-semibold text-sage hover:underline"
                    >
                      <Globe className="h-4 w-4" /> Situs resmi
                    </a>
                  )}
                </Card>
                <Card className="p-5">
                  <h3 className="text-[13px] font-semibold text-ink">Ideologi</h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {party.ideology.map((i) => (
                      <span key={i} className="rounded-full px-3 py-1 text-[12.5px] font-medium" style={{ backgroundColor: `${party.color}14`, color: party.color }}>
                        {i}
                      </span>
                    ))}
                  </div>
                  <h3 className="mt-5 flex items-center gap-2 text-[13px] font-semibold text-ink">
                    <Target className="h-4 w-4 text-ink-muted" /> Fokus utama
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {party.focusAreas.map((a) => (
                      <span key={a} className="rounded-full border border-line px-3 py-1 text-[12.5px] text-ink-soft">
                        {a}
                      </span>
                    ))}
                  </div>
                </Card>
              </aside>
            </div>
          )}

          {tab === "visi-misi" && (
            <div className="space-y-5">
              <Card className="relative overflow-hidden px-6 py-10 sm:px-12 sm:py-14">
                <div aria-hidden className="absolute inset-0 opacity-[0.07]" style={{ background: `linear-gradient(135deg, ${party.color}, transparent 60%)` }} />
                <p className="eyebrow relative" style={{ color: party.color }}>
                  Visi
                </p>
                <blockquote className="relative mt-4 max-w-3xl font-display text-[24px] italic leading-snug text-ink sm:text-[32px]">
                  &ldquo;{party.vision}&rdquo;
                </blockquote>
              </Card>
              <Card className="p-6 sm:p-8">
                <h2 className="font-display text-[22px] font-medium text-ink">Misi</h2>
                <ol className="mt-5 space-y-4">
                  {party.mission.map((m, i) => (
                    <li key={m} className="flex gap-4">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-white"
                        style={{ backgroundColor: party.color }}
                      >
                        {i + 1}
                      </span>
                      <p className="pt-1 text-[15px] leading-relaxed text-ink-soft">{m}</p>
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          )}

          {tab === "rekam-jejak" && (
            <Card className="p-6 sm:p-8">
              <ol className="relative space-y-7 before:absolute before:bottom-2 before:left-[19px] before:top-2 before:w-px before:bg-line">
                {[...party.trackRecords]
                  .sort((a, b) => b.year - a.year)
                  .map((tr) => {
                    const Icon = categoryIcon(tr.category);
                    return (
                      <li key={tr.id} className="relative flex gap-5">
                        <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink-soft">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1 space-y-1.5 pt-1">
                          <div className="flex flex-wrap items-center gap-2 text-[12px]">
                            <span className="font-mono text-ink-muted">{tr.year}</span>
                            <span className="rounded-full bg-surface-sunken px-2 py-0.5 text-ink-soft">{categoryLabel(tr.category)}</span>
                            <span className={cx("rounded-full px-2 py-0.5 font-semibold", sentimentBadge(tr.sentiment))}>
                              {sentimentLabel(tr.sentiment)}
                            </span>
                          </div>
                          <h3 className="text-[16px] font-semibold text-ink">{tr.title}</h3>
                          <p className="text-[14px] leading-relaxed text-ink-soft">{tr.description}</p>
                        </div>
                      </li>
                    );
                  })}
              </ol>
            </Card>
          )}

          {tab === "pemilu" && (
            <div className="grid gap-4 md:grid-cols-2">
              {[...party.electionResults].reverse().map((result) => {
                const seatPct = (result.seats / result.totalSeats) * 100;
                return (
                  <Card key={`${result.year}-${result.electionType}`} className="space-y-5 p-6">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="eyebrow text-ink-muted">{result.electionType}</p>
                        <h3 className="mt-1 font-display text-[26px] font-medium text-ink">Pemilu {result.year}</h3>
                      </div>
                      <span className="rounded-full bg-brand-800 px-3 py-1 text-[12px] font-semibold text-cream">Peringkat {result.rank}</span>
                    </div>
                    <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line">
                      {[
                        { label: "Suara", value: `${result.percentage.toFixed(2)}%` },
                        { label: "Kursi", value: `${result.seats}/${result.totalSeats}` },
                        { label: "Total suara", value: result.votes.toLocaleString("id-ID") },
                      ].map((item) => (
                        <div key={item.label} className="bg-white px-3 py-3">
                          <dd className="text-[16px] font-semibold text-ink tabular-nums">{item.value}</dd>
                          <dt className="text-[11.5px] text-ink-muted">{item.label}</dt>
                        </div>
                      ))}
                    </dl>
                    <div className="space-y-3">
                      {[
                        { label: "Perolehan suara", pct: result.percentage },
                        { label: "Proporsi kursi", pct: seatPct },
                      ].map((bar) => (
                        <div key={bar.label}>
                          <div className="mb-1.5 flex justify-between text-[12px] text-ink-muted">
                            <span>{bar.label}</span>
                            <span className="font-mono">{bar.pct.toFixed(1)}%</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-mist">
                            <div className="h-full rounded-full" style={{ width: `${Math.min(bar.pct * 4, 100)}%`, backgroundColor: party.color }} />
                          </div>
                        </div>
                      ))}
                      <p className="text-[11.5px] text-ink-muted">Batang diperbesar 4× agar perbedaan antarpemilu terlihat.</p>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </Container>
    </>
  );
}

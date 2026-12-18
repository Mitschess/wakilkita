"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Gavel, Lightbulb, Sparkles } from "lucide-react";
import type { StrategicIssue } from "@/lib/data/issues";
import type { Candidate, IssueStance } from "@/lib/types";
import { avatarFallback, createInitialAvatar } from "@/lib/avatar";
import { SourceCitation } from "@/components/ui/SourceCitation";
import { Card, Container, PageHeader, cx } from "@/components/ui/kit";

function IssuesContent({
  issues,
  stancesByIssue,
}: {
  issues: StrategicIssue[];
  stancesByIssue: { issueId: string; candidate: Candidate; stance: IssueStance }[];
}) {
  const defaultSlug = issues[0]?.slug ?? "";
  const searchParams = useSearchParams();
  const [slug, setSlug] = useState(() => {
    const fromUrl = searchParams.get("isu");
    return issues.some((i) => i.slug === fromUrl) ? (fromUrl as string) : defaultSlug;
  });

  const index = Math.max(0, issues.findIndex((i) => i.slug === slug));
  const issue = issues[index];
  const prev = issues[index - 1];
  const next = issues[index + 1];

  const select = (s: string) => {
    setSlug(s);
    window.history.replaceState(null, "", `/isu?isu=${s}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!issue) {
    return (
      <Container className="py-12 text-center text-sm text-ink-muted">
        Belum ada isu strategis yang diterbitkan.
      </Container>
    );
  }

  const stances = stancesByIssue.filter(
    (s) => s.issueId === issue.id || s.issueId === issue.slug,
  );

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Beranda", href: "/" }, { label: "Isu strategis" }]}
        eyebrow="Isu strategis"
        title={
          <>
            Pahami isunya <em className="text-sage">sebelum</em> menilai janjinya.
          </>
        }
        description={`${issues.length} perdebatan kebijakan nasional: ringkasan, konteks, regulasi, dan turunan masalahnya — tanpa framing kampanye.`}
      >
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:hidden">
          {issues.map((it, i) => (
            <button
              key={it.id}
              type="button"
              onClick={() => select(it.slug)}
              className={cx(
                "shrink-0 rounded-full border px-4 py-2 text-[13px] font-medium transition-colors",
                it.slug === issue.slug ? "border-brand-800 bg-brand-800 text-cream" : "border-line bg-white text-ink-soft",
              )}
            >
              <span className="mr-1.5 font-mono text-[11px] opacity-60">{String(i + 1).padStart(2, "0")}</span>
              {it.title}
            </button>
          ))}
        </div>
      </PageHeader>

      <Container className="grid gap-8 py-8 lg:grid-cols-[280px_1fr] lg:items-start">
        <aside className="hidden lg:sticky lg:top-24 lg:block">
          <nav aria-label="Daftar isu strategis" className="space-y-1">
            {issues.map((it, i) => {
              const active = it.slug === issue.slug;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => select(it.slug)}
                  aria-current={active ? "true" : undefined}
                  className={cx(
                    "group flex w-full items-start gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors",
                    active ? "bg-white shadow-[0_10px_30px_-20px_rgba(18,19,23,0.5)] ring-1 ring-line" : "hover:bg-white/60",
                  )}
                >
                  <span className={cx("mt-0.5 font-mono text-[12px]", active ? "text-sage" : "text-ink-muted")}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0">
                    <span className={cx("block text-[14.5px] font-semibold leading-snug", active ? "text-ink" : "text-ink-soft group-hover:text-ink")}>
                      {it.title}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-[12.5px] leading-snug text-ink-muted">{it.summary}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <article key={issue.slug} className="min-w-0 space-y-5 animate-fade-in">
          <Card className="relative overflow-hidden p-6 sm:p-9">
            <span aria-hidden className="pointer-events-none absolute -right-4 -top-10 select-none font-display text-[180px] font-medium leading-none text-ink/[0.04]">
              {String(index + 1).padStart(2, "0")}
            </span>
            <p className="eyebrow text-sage">Isu {String(index + 1).padStart(2, "0")}</p>
            <h2 className="mt-3 font-display text-[34px] font-medium leading-[1.05] tracking-tight text-ink sm:text-[44px]">{issue.title}</h2>
            <p className="mt-3 text-[17px] leading-relaxed text-ink">{issue.summary}</p>
            <p className="mt-4 max-w-3xl text-[15px] leading-[1.75] text-ink-soft">{issue.description}</p>
            <Link
              href={`/asisten?q=${encodeURIComponent(`Apa itu ${issue.title}?`)}`}
              className="mt-6 inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-ink transition-colors hover:border-ink"
            >
              <Sparkles className="h-4 w-4 text-sage" /> Tanya asisten soal isu ini
            </Link>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {issue.subIssues.map((sub, i) => (
              <Card key={sub.id} className="p-5">
                <span className="font-mono text-[11px] text-ink-muted">
                  {index + 1}.{i + 1}
                </span>
                <h3 className="mt-2 text-[15px] font-semibold leading-snug text-ink">{sub.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-soft">{sub.description}</p>
              </Card>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <Card className="p-6">
              <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                <Lightbulb className="h-4 w-4 text-sage" /> Konteks
              </h3>
              <p className="mt-3 text-[14.5px] leading-relaxed text-ink-soft">{issue.context}</p>
            </Card>
            {issue.relatedLaw && (
              <Card className="bg-brand-800 p-6 text-cream">
                <h3 className="flex items-center gap-2 text-[13px] font-semibold text-signal">
                  <Gavel className="h-4 w-4" /> Regulasi terkait
                </h3>
                <p className="mt-3 font-display text-[19px] leading-snug">{issue.relatedLaw}</p>
              </Card>
            )}
          </div>

          {stances.length > 0 && (
            <Card className="p-6 sm:p-7">
              <h3 className="font-display text-[22px] font-medium text-ink">Sikap tokoh yang tercatat</h3>
              <p className="mt-1 text-[13.5px] text-ink-muted">Diambil dari profil lengkap beserta berita pendukungnya.</p>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {stances.map(({ candidate, stance }) => (
                  <li key={`${candidate.id}-${stance.id}`}>
                    <Link
                      href={`/kandidat/${candidate.slug}`}
                      className="group flex items-start gap-3 rounded-2xl border border-line p-3.5 transition-colors hover:border-ink"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={candidate.photoUrl || createInitialAvatar(candidate.name)}
                        onError={avatarFallback(candidate.name)}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-xl bg-mist object-cover object-top"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold text-ink group-hover:text-sage">{candidate.name}</span>
                        <span className="mt-1 inline-block rounded-full bg-brand-800 px-2.5 py-0.5 text-[11.5px] text-cream">{stance.stance}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {issue.sources.length > 0 && (
            <Card className="p-6">
              <SourceCitation sources={issue.sources} />
            </Card>
          )}

          <nav className="grid gap-3 pt-2 sm:grid-cols-2" aria-label="Isu lain">
            {prev ? (
              <button type="button" onClick={() => select(prev.slug)} className="group rounded-2xl border border-line bg-white p-5 text-left transition-colors hover:border-ink">
                <span className="flex items-center gap-1.5 text-[12px] text-ink-muted">
                  <ArrowLeft className="h-3.5 w-3.5" /> Sebelumnya
                </span>
                <span className="mt-1 block font-display text-[18px] text-ink">{prev.title}</span>
              </button>
            ) : (
              <span />
            )}
            {next && (
              <button type="button" onClick={() => select(next.slug)} className="group rounded-2xl border border-line bg-white p-5 text-right transition-colors hover:border-ink">
                <span className="flex items-center justify-end gap-1.5 text-[12px] text-ink-muted">
                  Berikutnya <ArrowRight className="h-3.5 w-3.5" />
                </span>
                <span className="mt-1 block font-display text-[18px] text-ink">{next.title}</span>
              </button>
            )}
          </nav>
        </article>
      </Container>
    </>
  );
}

export function IssuesClient({
  issues,
  stancesByIssue,
}: {
  issues: StrategicIssue[];
  stancesByIssue: { issueId: string; candidate: Candidate; stance: IssueStance }[];
}) {
  return (
    <div className="min-h-screen pb-16">
      <Suspense fallback={<div className="p-10 text-center text-[13px] text-ink-muted">Memuat isu…</div>}>
        <IssuesContent issues={issues} stancesByIssue={stancesByIssue} />
      </Suspense>
    </div>
  );
}

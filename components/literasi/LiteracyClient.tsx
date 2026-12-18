"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen, Check, Copy, SearchX } from "lucide-react";
import type { GlossaryTerm, LiteracyArticle } from "@/lib/types";
import { Card, Chip, Container, EmptyState, PageHeader, Pagination, SearchField, StatRow, buttonClass, cx } from "@/components/ui/kit";

const PER_PAGE = 10;

export function LiteracyClient({
  articles: allArticles,
  glossary: allGlossary,
}: {
  articles: LiteracyArticle[];
  glossary: GlossaryTerm[];
}) {
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [letter, setLetter] = useState("all");
  const [page, setPage] = useState(1);
  const [copied, setCopied] = useState<string | null>(null);

  const categories = useMemo(
    () => Array.from(new Set(allArticles.map((a) => a.category))),
    [allArticles],
  );
  const letters = useMemo(
    () =>
      Array.from(
        new Set(allGlossary.map((g) => g.term.charAt(0).toUpperCase()).filter((c) => /[A-Z]/.test(c))),
      ).sort(),
    [allGlossary],
  );

  const articles = category === "all" ? allArticles : allArticles.filter((a) => a.category === category);
  const [lead, ...rest] = articles;

  const glossary = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...allGlossary]
      .sort((a, b) => a.term.localeCompare(b.term, "id"))
      .filter((g) => {
        if (letter !== "all" && g.term.charAt(0).toUpperCase() !== letter) return false;
        if (!q) return true;
        return (
          g.term.toLowerCase().includes(q) ||
          g.definition.toLowerCase().includes(q) ||
          (g.relatedTerms ?? []).some((t) => t.toLowerCase().includes(q))
        );
      });
  }, [allGlossary, query, letter]);

  const totalPages = Math.max(1, Math.ceil(glossary.length / PER_PAGE));
  const current = Math.min(page, totalPages);
  const visible = glossary.slice((current - 1) * PER_PAGE, current * PER_PAGE);

  const copy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(id);
    setTimeout(() => setCopied(null), 1800);
  };

  return (
    <div className="min-h-screen pb-20">
      <PageHeader
        crumbs={[{ label: "Beranda", href: "/" }, { label: "Literasi" }]}
        eyebrow="Literasi politik"
        title={
          <>
            Bacaan singkat, istilah yang <em className="text-sage">jelas</em>.
          </>
        }
        description="Konsep tata negara, sistem pemilu, cara memeriksa informasi politik, dan glosarium istilah — netral dan mudah dipahami."
        aside={
          <StatRow
            items={[
              { label: "Artikel", value: allArticles.length },
              { label: "Istilah", value: allGlossary.length },
            ]}
          />
        }
      >
        <div className="flex flex-wrap gap-2">
          <a href="#artikel" className={buttonClass.primary}>
            <BookOpen className="h-4 w-4" /> Artikel
          </a>
          <a href="#glosarium" className={buttonClass.outline}>
            Glosarium A–Z
          </a>
        </div>
      </PageHeader>

      <section id="artikel" className="scroll-mt-24 py-12">
        <Container className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="font-display text-[30px] font-medium tracking-tight text-ink">Artikel &amp; panduan</h2>
            <div className="flex flex-wrap gap-2">
              <Chip active={category === "all"} onClick={() => setCategory("all")}>
                Semua
              </Chip>
              {categories.map((c) => (
                <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
                  {c}
                </Chip>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {lead && (
              <Link
                href={`/literasi/${lead.slug}`}
                className="group relative flex min-h-[300px] flex-col justify-end overflow-hidden rounded-[24px] bg-brand-800 p-7 text-cream sm:p-9 lg:row-span-2"
              >
                <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sage/50 blur-3xl" />
                <div aria-hidden className="absolute inset-0 bg-grid opacity-[0.07] invert" />
                <span className="relative w-fit rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold text-signal">{lead.category}</span>
                <h3 className="relative mt-4 font-display text-[30px] font-medium leading-[1.08] tracking-tight sm:text-[38px]">{lead.title}</h3>
                <p className="relative mt-3 line-clamp-3 max-w-lg text-[14.5px] leading-relaxed text-brand-300">{lead.excerpt}</p>
                <span className="relative mt-6 inline-flex items-center gap-2 text-[13.5px] font-semibold">
                  Baca · {lead.readTime} menit <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            )}
            {rest.map((a) => (
              <Link
                key={a.id}
                href={`/literasi/${a.slug}`}
                className="group flex flex-col rounded-[24px] border border-line bg-white p-6 transition-colors hover:border-line-strong"
              >
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-sage">{a.category}</span>
                  <span className="text-ink-muted">{a.readTime} menit</span>
                </div>
                <h3 className="mt-3 font-display text-[21px] font-medium leading-snug tracking-tight text-ink group-hover:text-sage">{a.title}</h3>
                <p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-ink-soft">{a.excerpt}</p>
                <span className="mt-auto flex items-center justify-end pt-4 text-ink-muted">
                  <ArrowUpRight className="h-4 w-4 group-hover:text-sage" />
                </span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section id="glosarium" className="scroll-mt-24 border-t border-line bg-white py-12">
        <Container className="space-y-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="font-display text-[30px] font-medium tracking-tight text-ink">Glosarium</h2>
              <p className="mt-1 text-[14px] text-ink-muted">Istilah pemilu, lembaga negara, dan tata kelola pemerintahan.</p>
            </div>
            <SearchField
              value={query}
              onChange={(q) => {
                setQuery(q);
                setPage(1);
              }}
              placeholder="Cari istilah, mis. dapil, APBD, KPU"
              className="w-full lg:w-[360px]"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {["all", ...letters].map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => {
                  setLetter(l);
                  setPage(1);
                }}
                aria-pressed={letter === l}
                className={cx(
                  "h-9 min-w-9 rounded-full px-3 font-mono text-[12.5px] transition-colors",
                  letter === l ? "bg-brand-800 text-cream" : "text-ink-soft hover:bg-surface-sunken hover:text-ink",
                )}
              >
                {l === "all" ? "Semua" : l}
              </button>
            ))}
          </div>

          {visible.length > 0 ? (
            <>
              <dl className="grid gap-3 md:grid-cols-2">
                {visible.map((g) => (
                  <Card key={g.id} className="group flex flex-col bg-cream/40 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <dt className="font-display text-[21px] font-medium leading-tight text-ink">{g.term}</dt>
                      <button
                        type="button"
                        onClick={() => copy(g.id, `${g.term}: ${g.definition}`)}
                        aria-label={`Salin definisi ${g.term}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-white hover:text-ink"
                      >
                        {copied === g.id ? <Check className="h-4 w-4 text-verified" /> : <Copy className="h-4 w-4" />}
                      </button>
                    </div>
                    <dd className="mt-2 text-[14px] leading-relaxed text-ink-soft">{g.definition}</dd>
                    {g.relatedTerms && g.relatedTerms.length > 0 && (
                      <dd className="mt-auto flex flex-wrap gap-1.5 pt-4">
                        {g.relatedTerms.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => {
                              setQuery(t);
                              setLetter("all");
                              setPage(1);
                            }}
                            className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[12px] text-ink-soft transition-colors hover:border-ink hover:text-ink"
                          >
                            {t}
                          </button>
                        ))}
                      </dd>
                    )}
                  </Card>
                ))}
              </dl>
              <Pagination page={current} totalPages={totalPages} onChange={setPage} />
            </>
          ) : (
            <EmptyState
              icon={<SearchX className="h-5 w-5" />}
              title="Istilah tidak ditemukan"
              description="Coba kata lain atau tampilkan semua abjad."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setLetter("all");
                  }}
                  className={buttonClass.outline}
                >
                  Tampilkan semua
                </button>
              }
            />
          )}
        </Container>
      </section>
    </div>
  );
}

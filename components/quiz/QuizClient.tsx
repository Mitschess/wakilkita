"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Info,
  RotateCcw,
  Scale,
  SkipForward,
  Target,
  X,
} from "lucide-react";
import {
  calculateQuizResults,
  type QuizCategorySummary,
  type QuizQuestionItem,
  type QuizResult,
} from "@/lib/quiz";
import { Card, Container, PageHeader, StatRow, buttonClass, cx } from "@/components/ui/kit";

export interface QuizPairMeta {
  number: string;
  names: string;
  slug: string;
  photos: [string, string];
}

type View = "intro" | "quiz" | "result";

function PairPhotos({ photos, size = 56, ring = "ring-white" }: { photos: [string, string]; size?: number; ring?: string }) {
  return (
    <div className="flex shrink-0">
      {photos.map((src, i) => (
        <span
          key={`${src}-${i}`}
          className={cx("relative overflow-hidden rounded-full bg-mist ring-4", ring, i > 0 && "-ml-3")}
          style={{ width: size, height: size }}
        >
          <Image src={src} alt="" fill sizes={`${size}px`} className="object-cover object-top" />
        </span>
      ))}
    </div>
  );
}

function IssueChips({ issues, dark = false }: { issues: string[]; dark?: boolean }) {
  if (issues.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {issues.map((isu) => (
        <span
          key={isu}
          className={cx(
            "rounded-full px-2.5 py-1 text-[12px] font-medium",
            dark ? "bg-white/10 text-cream" : "border border-line bg-cream/60 text-ink-soft",
          )}
        >
          {isu}
        </span>
      ))}
    </div>
  );
}

function TopResult({
  result,
  pairs,
}: {
  result: QuizResult;
  pairs: Record<string, QuizPairMeta>;
}) {
  const pair = pairs[result.candidateId];
  return (
    <div className="relative overflow-hidden rounded-[28px] bg-brand-800 p-6 text-cream sm:p-9">
      <div aria-hidden className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-sage/50 blur-3xl" />
      <div aria-hidden className="absolute inset-0 bg-grid opacity-[0.06] invert" />
      <div className="relative grid gap-8 md:grid-cols-[1fr_auto] md:items-end">
        <div className="space-y-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-signal px-3 py-1 text-[12px] font-semibold text-ink">
            <Target className="h-3.5 w-3.5" /> Paling selaras
          </span>
          {pair && <PairPhotos photos={pair.photos} size={72} ring="ring-brand-800" />}
          <div>
            <p className="font-mono text-[12px] text-brand-300">Paslon {pair?.number ?? "—"} · Pilpres 2024</p>
            <h2 className="mt-1 font-display text-[30px] font-medium leading-[1.08] tracking-tight sm:text-[40px]">
              {pair?.names ?? result.candidateName}
            </h2>
          </div>
          <IssueChips issues={result.topIssues} dark />
        </div>
        <div className="md:text-right">
          <p className="font-display text-[84px] font-medium leading-none tracking-tight tabular-nums sm:text-[112px]">
            {result.matchPercentage}
            <span className="text-[36px] text-brand-300 sm:text-[44px]">%</span>
          </p>
          <p className="mt-1 text-[13px] text-brand-300">keselarasan dengan jawabanmu</p>
        </div>
      </div>
      <div className="relative mt-8 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-signal transition-all duration-1000" style={{ width: `${result.matchPercentage}%` }} />
      </div>
      {pair && (
        <Link
          href={`/kandidat/${pair.slug}`}
          className="relative mt-6 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-[13px] font-semibold transition-colors hover:bg-white/20"
        >
          Rekam jejak &amp; program <ArrowUpRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

function ResultRow({
  result,
  rank,
  pairs,
}: {
  result: QuizResult;
  rank: number;
  pairs: Record<string, QuizPairMeta>;
}) {
  const pair = pairs[result.candidateId];
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center gap-4">
        <span className="hidden font-mono text-[13px] text-ink-muted sm:block">{String(rank).padStart(2, "0")}</span>
        {pair && <PairPhotos photos={pair.photos} size={48} />}
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11.5px] text-ink-muted">Paslon {pair?.number ?? "—"}</p>
          <h3 className="truncate font-display text-[19px] font-medium leading-snug text-ink">{pair?.names ?? result.candidateName}</h3>
        </div>
        <p className="font-display text-[34px] font-medium leading-none tabular-nums text-ink">
          {result.matchPercentage}
          <span className="text-[16px] text-ink-muted">%</span>
        </p>
      </div>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-mist">
        <div className="h-full rounded-full bg-sage transition-all duration-1000" style={{ width: `${result.matchPercentage}%` }} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <IssueChips issues={result.topIssues} />
        {pair && (
          <Link href={`/kandidat/${pair.slug}`} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink hover:text-sage">
            Lihat profil <ArrowUpRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </Card>
  );
}

export default function QuizClient({
  questions,
  pairs,
  compareQuery,
  quizError,
}: {
  questions: QuizQuestionItem[];
  pairs: Record<string, QuizPairMeta>;
  compareQuery: string;
  quizError?: string;
}) {
  const [view, setView] = useState<View>("intro");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<string | null>(null);

  const total = questions.length;
  const categories = useMemo<QuizCategorySummary[]>(() => {
    const map = new Map<string, QuizCategorySummary>();
    for (const q of questions) {
      const existing = map.get(q.category);
      if (existing) existing.count++;
      else map.set(q.category, { id: q.category, label: q.categoryLabel, count: 1 });
    }
    return [...map.values()];
  }, [questions]);

  const question = questions[index];
  const category = categories.find((c) => c.id === question?.category);
  const answeredCount = Object.keys(answers).length;
  const candidateNames = useMemo(
    () => Object.fromEntries(Object.entries(pairs).map(([k, v]) => [k, v.names])),
    [pairs],
  );
  const results = useMemo(
    () => (view === "result" ? calculateQuizResults(questions, answers, candidateNames) : []),
    [view, questions, answers, candidateNames],
  );

  const scrollTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  const next = () => {
    if (index < total - 1) setIndex((i) => i + 1);
    else {
      setView("result");
      scrollTop();
    }
  };

  const choose = (optionId: string) => {
    if (pending || !question) return;
    setPending(optionId);
    setAnswers((prev) => ({ ...prev, [question.id]: optionId }));
    setTimeout(() => {
      setPending(null);
      next();
    }, 280);
  };

  const start = () => {
    if (total === 0) return;
    setAnswers({});
    setIndex(0);
    setPending(null);
    setView("quiz");
    scrollTop();
  };

  if (view === "intro") {
    return (
      <div className="min-h-screen pb-20">
        <PageHeader
          crumbs={[{ label: "Beranda", href: "/" }, { label: "Kuis isu" }]}
          eyebrow="Kuis isu"
          title={
            <>
              Seberapa dekat gagasanmu dengan <em className="text-sage">paslon 2024</em>?
            </>
          }
          description={`Jawab ${total} pertanyaan soal isu strategis. Hasilnya memetakan kedekatan gagasan — bukan rekomendasi siapa yang harus kamu pilih.`}
          aside={
            <StatRow
              items={[
                { label: "Pertanyaan", value: total },
                { label: "Kategori", value: categories.length },
                { label: "Menit", value: `±${Math.max(2, Math.round(total / 3))}` },
              ]}
            />
          }
        >
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={start} disabled={total === 0} className={cx(buttonClass.primary, "disabled:opacity-50")}>
              Mulai kuis <ArrowRight className="h-4 w-4" />
            </button>
            <Link href="/isu" className={buttonClass.outline}>
              Baca isu dulu
            </Link>
          </div>
        </PageHeader>

        <Container className="grid gap-6 py-12 lg:grid-cols-[1.2fr_1fr]">
          {quizError && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-partial/40 bg-partial/10 px-4 py-3 text-xs text-ink lg:col-span-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-partial" />
              <span>{quizError}</span>
            </div>
          )}

          <Card className="p-6 sm:p-8">
            <p className="eyebrow text-ink-muted">Cara kerja</p>
            <ol className="mt-5 space-y-5">
              {[
                ["Pilih jawaban paling dekat", "Tiap pertanyaan punya beberapa sudut pandang kebijakan. Tidak ada jawaban benar atau salah."],
                ["Skor dihitung per isu", "Setiap jawaban punya bobot 0–3 terhadap penekanan program tiap paslon berdasarkan dokumen visi-misi."],
                ["Lihat peta keselarasan", "Persentase menunjukkan kedekatan, lalu lanjutkan dengan memeriksa rekam jejak dan sumbernya."],
              ].map(([title, desc], i) => (
                <li key={title} className="flex gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-800 font-mono text-[12px] text-cream">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-[15px] font-semibold text-ink">{title}</p>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-ink-soft">{desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="overflow-hidden">
            <p className="eyebrow border-b border-line px-6 py-4 text-ink-muted">{categories.length} kategori isu</p>
            <ul className="divide-y divide-line">
              {categories.map((c, i) => (
                <li key={c.id} className="flex items-center gap-4 px-6 py-3.5">
                  <span className="font-mono text-[12px] text-ink-muted">{String(i + 1).padStart(2, "0")}</span>
                  <span className="flex-1 text-[14px] text-ink">{c.label}</span>
                  <span className="rounded-full bg-surface-sunken px-2 py-0.5 font-mono text-[11.5px] text-ink-soft">{c.count} soal</span>
                </li>
              ))}
            </ul>
          </Card>

          <div className="flex items-start gap-3 rounded-[22px] border border-line bg-white p-5 lg:col-span-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
            <p className="text-[13.5px] leading-relaxed text-ink-soft">
              Kuis ini alat refleksi netral, bukan endorsement. Bobot jawaban disusun dari dokumen visi-misi Pilpres 2024 dan bisa
              tidak mencerminkan sikap politik kandidat secara utuh. Keputusan tetap milikmu.
            </p>
          </div>
        </Container>
      </div>
    );
  }

  if (view === "result") {
    const [top, ...others] = results;
    return (
      <div className="min-h-screen pb-20">
        <PageHeader
          crumbs={[{ label: "Beranda", href: "/" }, { label: "Kuis isu", href: "/quiz" }, { label: "Hasil" }]}
          eyebrow="Hasil kuis"
          title={
            <>
              Peta <em className="text-sage">keselarasan</em> gagasanmu.
            </>
          }
          description={`Dihitung dari ${answeredCount} dari ${total} pertanyaan yang kamu jawab. Persentase menunjukkan kedekatan jawabanmu dengan penekanan program tiap paslon.`}
        />
        <Container className="space-y-4 py-10">
          {top ? (
            <>
              <TopResult result={top} pairs={pairs} />
              {others.map((r, i) => (
                <ResultRow key={r.candidateId} result={r} rank={i + 2} pairs={pairs} />
              ))}
            </>
          ) : (
            <Card className="p-8 text-center">
              <p className="font-display text-[22px] text-ink">Belum ada jawaban</p>
              <p className="mt-1 text-[14px] text-ink-muted">Kamu melewati semua pertanyaan. Coba ulangi dan pilih jawaban.</p>
            </Card>
          )}

          <div className="flex flex-col gap-4 rounded-[22px] border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-3 text-[13.5px] leading-relaxed text-ink-soft">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
              Lanjutkan dengan membandingkan rekam jejak dan memeriksa sumber sebelum memutuskan.
            </p>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button type="button" onClick={start} className={buttonClass.outline}>
                <RotateCcw className="h-4 w-4" /> Ulang kuis
              </button>
              <Link href={`/bandingkan${compareQuery}`} className={buttonClass.primary}>
                <Scale className="h-4 w-4" /> Bandingkan paslon
              </Link>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  if (!question) return null;
  const selected = pending ?? answers[question.id];
  return (
    <div className="min-h-[calc(100vh-68px)] bg-white pb-16 bg-grid">
      <div className="mx-auto w-full max-w-3xl px-4 pt-8 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => setView("intro")} className={buttonClass.ghost}>
            <X className="h-4 w-4" /> Keluar
          </button>
          <span className="font-mono text-[12.5px] text-ink-muted">
            {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
          </span>
        </div>

        <div className="mt-5 flex gap-1" aria-hidden>
          {questions.map((q, i) => (
            <button
              key={q.id}
              type="button"
              tabIndex={-1}
              onClick={() => setIndex(i)}
              className={cx(
                "h-1.5 flex-1 rounded-full transition-colors",
                i === index ? "bg-brand-800" : answers[q.id] ? "bg-sage" : "bg-mist hover:bg-line-strong",
              )}
            />
          ))}
        </div>

        <section key={question.id} className="mt-10 animate-fade-in-up">
          {category && <span className="rounded-full bg-gold-50 px-3 py-1 text-[12.5px] font-semibold text-sage">{category.label}</span>}
          <h1 className="mt-5 font-display text-[30px] font-medium leading-[1.12] tracking-tight text-ink sm:text-[40px]">
            {question.question}
          </h1>

          <div className="mt-8 space-y-3" role="radiogroup" aria-label="Pilihan jawaban">
            {question.options.map((opt, i) => {
              const active = selected === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => choose(opt.id)}
                  className={cx(
                    "group flex w-full items-start gap-4 rounded-[20px] border p-4 text-left transition-all sm:p-5",
                    active ? "border-brand-800 bg-brand-800 text-cream shadow-lift" : "border-line bg-white hover:-translate-y-0.5 hover:border-ink",
                  )}
                >
                  <span
                    className={cx(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[12.5px] font-semibold transition-colors",
                      active ? "bg-signal text-ink" : "bg-surface-sunken text-ink-soft group-hover:bg-brand-800 group-hover:text-cream",
                    )}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className={cx("pt-1 text-[15px] leading-relaxed", active ? "text-cream" : "text-ink")}>{opt.text}</span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
          <button type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className={cx(buttonClass.ghost, "disabled:opacity-40")}>
            <ArrowLeft className="h-4 w-4" /> Sebelumnya
          </button>
          <button type="button" onClick={next} className={buttonClass.ghost}>
            {index < total - 1 ? (
              <>
                Lewati <SkipForward className="h-4 w-4" />
              </>
            ) : (
              <>
                Lihat hasil <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

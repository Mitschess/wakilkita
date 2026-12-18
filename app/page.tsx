export const dynamic = "force-dynamic";

import React from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Landmark,
  ListChecks,
  MapPin,
  Scale,
  Sparkles,
  Vote,
} from "lucide-react";
import {
  fetchAllArticles,
  fetchAllCandidatesSummary,
  fetchAllIssues,
  fetchAllParties,
} from "@/lib/db/repository";
import { getCandidateCountsByProvince } from "@/lib/map/province-stats";
import type { Candidate, OfficeKind } from "@/lib/types";
import { CandidateCard } from "@/components/candidate/CandidateCard";
import { AssistantPreview, HeroSearch, HomeMap, type AssistantDemo } from "@/components/home/HeroInteractive";
import { FaceStrip, FaceWall } from "@/components/home/FaceWall";
import { ArrowLink, Container, SectionHeading, PartyMark } from "@/components/ui/kit";
import AnimatedContent from "@/components/AnimatedContent";

const OFFICES: { kind: OfficeKind; label: string }[] = [
  { kind: "gubernur", label: "Gubernur" },
  { kind: "bupati", label: "Bupati" },
  { kind: "wali_kota", label: "Wali kota" },
  { kind: "anggota_dpr", label: "Anggota DPR RI" },
];

const QUESTIONS = [
  "Siapa bupati Banyuwangi?",
  "Anggota DPR dari dapil Jawa Timur IV",
  "Apa itu ambang batas parlemen?",
];

const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : undefined;

/** Ambil n orang secara merata dari daftar agar dinding wajah beragam. */
function spread<T>(list: T[], n: number, offset = 0) {
  if (list.length <= n) return list;
  const step = list.length / n;
  return Array.from({ length: n }, (_, i) => list[Math.floor(i * step + offset) % list.length]);
}

export default async function Home() {
  const [
    { candidates: mockCandidates },
    { articles: mockArticles },
    { parties: mockParties },
    { issues: strategicIssues },
  ] = await Promise.all([
    fetchAllCandidatesSummary(),
    fetchAllArticles(),
    fetchAllParties(),
    fetchAllIssues(),
  ]);
  const total = mockCandidates.length;
  const byKind = (kind: OfficeKind) => mockCandidates.filter((c) => c.currentOffice?.kind === kind);
  const counts = Object.fromEntries(OFFICES.map((o) => [o.kind, byKind(o.kind).length])) as Record<OfficeKind, number>;

  // Dinding wajah: campuran gubernur, wali kota, bupati, dan anggota DPR
  const withPhoto = (list: Candidate[]) => list.filter((c) => c.photoUrl);
  const governors = withPhoto(byKind("gubernur"));
  const mayors = withPhoto(byKind("wali_kota"));
  const regents = withPhoto(byKind("bupati"));
  const dpr = withPhoto(byKind("anggota_dpr"));
  const columns: Candidate[][] = [
    [...spread(governors, 4), ...spread(regents, 3, 7)],
    [...spread(dpr, 4, 3), ...spread(governors, 3, 2)],
    [...spread(mayors, 4, 1), ...spread(dpr, 3, 11)],
  ];
  const strip = [...spread(governors, 6), ...spread(dpr, 4, 5), ...spread(mayors, 4)];

  const governor = governors.find((c) => c.currentOffice?.province === "Jawa Timur");
  const demo: AssistantDemo | undefined = governor && {
    name: governor.name,
    slug: governor.slug,
    photoUrl: governor.photoUrl,
    party: governor.party.shortName,
    title: governor.currentOffice?.title ?? "Gubernur Jawa Timur",
    since: formatDate(governor.currentOffice?.startDate),
  };

  const provinceCounts = getCandidateCountsByProvince(mockCandidates);
  const topProvinces = Object.entries(provinceCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxProvince = topProvinces[0]?.[1] ?? 1;

  const featured = mockCandidates
    .filter((c) => c.profileDepth !== "directory")
    .sort((a, b) => Number(Boolean(b.currentOffice)) - Number(Boolean(a.currentOffice)))
    .slice(0, 4);
  const [leadArticle, ...moreArticles] = mockArticles.slice(0, 4);

  return (
    <div className="flex flex-col bg-cream">
      {/* ============================== HERO */}
      <section className="relative -mt-[68px] overflow-hidden border-b border-line bg-white pt-[68px]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_70%_80%_at_0%_0%,black,transparent_75%)]"
        />
        <div aria-hidden className="pointer-events-none absolute -left-32 top-10 h-[420px] w-[420px] rounded-full bg-sage/10 blur-3xl" />

        <Container className="relative grid grid-cols-1 gap-10 [&>*]:min-w-0 pb-10 pt-10 sm:pt-14 lg:grid-cols-[1.06fr_0.94fr] lg:gap-16 lg:pb-0 lg:pt-0">
          <div className="flex flex-col justify-center lg:py-20">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-line bg-cream px-3 py-1.5 text-[12.5px] text-ink-soft animate-fade-in">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-verified/60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-verified" />
              </span>
              Masa jabatan 2024–2029 · Sumber KPU, DPR RI &amp; Wikipedia
            </p>

            <h1 className="mt-6 font-display text-[46px] font-medium leading-[0.98] tracking-[-0.03em] text-ink sm:text-[64px] lg:text-[74px]">
              Kenali siapa yang <em className="text-sage">mewakilimu.</em>
            </h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-soft sm:text-[17.5px]">
              {total.toLocaleString("id-ID")} profil gubernur, bupati, wali kota, dan anggota DPR RI — lengkap dengan
              partai, wilayah, dan sumbernya. Cari namanya, atau mulai dari daerahmu.
            </p>

            <div className="mt-8 max-w-xl">
              <HeroSearch />
            </div>

            <div className="mt-10 grid max-w-xl grid-cols-2 overflow-hidden rounded-[18px] border border-line bg-line sm:grid-cols-4 [&>*]:bg-white">
              {OFFICES.map((o, i) => (
                <Link
                  key={o.kind}
                  href={`/kandidat?jabatan=${o.kind}`}
                  className={`group px-4 py-3.5 transition-colors hover:bg-gold-50 ${i % 2 === 1 ? "border-l border-line" : ""} ${i >= 2 ? "border-t border-line sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""}`}
                >
                  <span className="block font-display text-[26px] font-medium leading-none tracking-tight text-ink tabular-nums">
                    {counts[o.kind].toLocaleString("id-ID")}
                  </span>
                  <span className="mt-1.5 flex items-center gap-1 text-[12.5px] text-ink-muted group-hover:text-sage">
                    {o.label}
                    <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                  </span>
                </Link>
              ))}
            </div>
          </div>

          <div className="relative hidden h-[480px] sm:block md:h-[540px] lg:h-[640px]">
            <FaceWall columns={columns} />
          </div>
        </Container>

        <div className="relative pb-10 sm:hidden">
          <FaceStrip people={strip} />
          <p className="mt-1 text-center text-[11px] font-medium text-ink-muted">
            Geser atau scroll untuk menjelajah · ketuk kartu untuk profil
          </p>
        </div>
      </section>

      {/* ============================== PETA */}
      <section className="py-20 sm:py-24">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            <div className="space-y-8">
              <SectionHeading
                eyebrow="Mulai dari daerahmu"
                title={
                  <>
                    Klik provinsi, lihat siapa yang <em className="text-sage">menjabat</em>.
                  </>
                }
                description="Peta membuka direktori yang sudah tersaring: gubernur, bupati, wali kota, dan wakil rakyat dari wilayah itu."
              />
              <div className="rounded-[22px] border border-line bg-white p-5">
                <p className="eyebrow mb-4 flex items-center gap-2 text-ink-muted">
                  <MapPin className="h-3.5 w-3.5" /> Profil terbanyak per provinsi
                </p>
                <ul className="space-y-3">
                  {topProvinces.map(([province, count]) => (
                    <li key={province}>
                      <Link href={`/kandidat?provinsi=${encodeURIComponent(province)}`} className="group flex items-center gap-3">
                        <span className="w-32 shrink-0 truncate text-[13.5px] font-medium text-ink group-hover:text-sage">
                          {province}
                        </span>
                        <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-mist">
                          <span
                            className="absolute inset-y-0 left-0 rounded-full bg-brand-800 transition-colors group-hover:bg-sage"
                            style={{ width: `${(count / maxProvince) * 100}%` }}
                          />
                        </span>
                        <span className="w-9 text-right font-mono text-[12px] text-ink-muted">{count}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="rounded-[28px] border border-line bg-white p-3 shadow-[0_30px_60px_-40px_rgba(18,19,23,0.35)]">
              <HomeMap provinceCounts={provinceCounts} />
            </div>
          </div>
        </Container>
      </section>

      {/* ============================== ASISTEN */}
      <section className="pb-20 sm:pb-24">
        <Container>
          <div className="relative overflow-hidden rounded-[32px] bg-ink-glow px-6 py-12 text-cream sm:px-12 sm:py-16">
            <div className="aurora opacity-60" aria-hidden />
            <div className="relative grid gap-12 lg:grid-cols-[1fr_0.95fr] lg:items-center">
              <div className="space-y-6">
                <p className="eyebrow text-signal">Asisten WakilKita</p>
                <h2 className="font-display text-[34px] font-medium leading-[1.04] tracking-tight sm:text-[48px]">
                  Tanya apa saja. Jawabannya <em className="text-gold-200">bersumber</em>.
                </h2>
                <p className="max-w-lg text-[15.5px] leading-relaxed text-brand-300">
                  Asisten mencari di direktori WakilKita lebih dulu, lalu melengkapinya dengan ringkasan Wikipedia.
                  Tanpa API berbayar, tanpa arahan memilih — setiap jawaban menyertakan asal datanya.
                </p>
                <ul className="space-y-2.5 text-[14px] text-brand-200">
                  {["Siapa menjabat di daerahmu", "Wakil rakyat per daerah pemilihan", "Istilah dan tahapan pemilu"].map(
                    (t) => (
                      <li key={t} className="flex items-center gap-2.5">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-signal/15 text-signal">
                          <Check className="h-3 w-3" />
                        </span>
                        {t}
                      </li>
                    ),
                  )}
                </ul>
                <div className="flex flex-wrap gap-2 pt-2">
                  {QUESTIONS.map((q) => (
                    <Link
                      key={q}
                      href={`/asisten?q=${encodeURIComponent(q)}`}
                      className="rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-2 text-[13px] text-brand-200 transition-colors hover:border-white/40 hover:text-cream"
                    >
                      {q}
                    </Link>
                  ))}
                </div>
                <Link
                  href="/asisten"
                  className="inline-flex items-center gap-2 rounded-full bg-cream px-6 py-3 text-[14.5px] font-semibold text-ink transition-colors hover:bg-white"
                >
                  <Sparkles className="h-4 w-4 text-sage" /> Buka asisten
                </Link>
              </div>
              {demo && <AssistantPreview demo={demo} />}
            </div>
          </div>
        </Container>
      </section>

      {/* ============================== PROFIL LENGKAP */}
      <section className="pb-20 sm:pb-24">
        <Container className="space-y-10">
          <SectionHeading
            eyebrow="Profil lengkap"
            title="Rekam jejak, janji, dan sumbernya."
            description="Sebagian profil sudah dilengkapi riwayat pendidikan, karier, janji politik, dan status verifikasi."
            action={<ArrowLink href="/kandidat">Semua {total.toLocaleString("id-ID")} profil</ArrowLink>}
          />
          <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
            {featured.map((candidate, index) => (
              <AnimatedContent key={candidate.id} distance={30} delay={index * 0.07} duration={0.6}>
                <CandidateCard candidate={candidate} />
              </AnimatedContent>
            ))}
          </div>
        </Container>
      </section>

      {/* ============================== ALAT BANTU */}
      <section className="border-y border-line bg-white py-20 sm:py-24">
        <Container className="space-y-10">
          <SectionHeading eyebrow="Alat bantu pemilih" title="Belajar, bandingkan, lalu uji pemahamanmu." />
          <div className="grid gap-4 lg:grid-cols-6">
            <Link
              href="/isu"
              className="group relative overflow-hidden rounded-[24px] border border-line bg-cream p-7 transition-colors hover:border-line-strong lg:col-span-3"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-sage shadow-sm">
                  <Scale className="h-6 w-6" />
                </span>
                <ArrowUpRight className="h-5 w-5 text-ink-muted transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-sage" />
              </div>
              <h3 className="mt-10 font-display text-[30px] font-medium tracking-tight text-ink">Isu strategis</h3>
              <p className="mt-2 max-w-md text-[14px] leading-relaxed text-ink-soft">
                {strategicIssues.length} perdebatan kebijakan nasional, lengkap dengan dasar hukum dan sumbernya.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {strategicIssues.slice(0, 4).map((issue) => (
                  <span key={issue.id} className="rounded-full border border-line bg-white px-3 py-1 text-[12.5px] text-ink-soft">
                    {issue.title}
                  </span>
                ))}
              </div>
            </Link>

            <Link
              href="/pemilu-101"
              className="group relative overflow-hidden rounded-[24px] bg-brand-800 p-7 text-cream transition-transform duration-500 hover:-translate-y-1 lg:col-span-3"
            >
              <div aria-hidden className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sage/40 blur-3xl" />
              <div className="relative flex items-start justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-signal">
                  <Vote className="h-6 w-6" />
                </span>
                <ArrowUpRight className="h-5 w-5 text-brand-300 transition-colors group-hover:text-cream" />
              </div>
              <h3 className="relative mt-10 font-display text-[30px] font-medium tracking-tight">Pemilu 101</h3>
              <p className="relative mt-2 max-w-md text-[14px] leading-relaxed text-brand-300">
                Tahapan pemilu, simulasi mencoblos di TPS, dan cara menangkal hoaks — dalam bahasa sehari-hari.
              </p>
              <div className="relative mt-6 flex flex-wrap gap-2">
                {["Tahapan", "Simulasi TPS", "Anti-hoaks"].map((t) => (
                  <span key={t} className="rounded-full bg-white/10 px-3 py-1 text-[12.5px] text-brand-200">
                    {t}
                  </span>
                ))}
              </div>
            </Link>

            <Link
              href="/partai"
              className="group flex flex-col rounded-[24px] border border-line bg-white p-6 transition-colors hover:border-line-strong lg:col-span-2"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-sunken text-ink">
                  <Landmark className="h-5 w-5" />
                </span>
                <ArrowRight className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-sage" />
              </div>
              <h3 className="mt-6 text-[17px] font-semibold text-ink">Partai politik</h3>
              <p className="mt-1 text-[13.5px] leading-relaxed text-ink-soft">
                {mockParties.length} partai di DPR: kursi, visi, dan kader yang menjabat.
              </p>
              <div className="mt-5 flex -space-x-2">
                {mockParties.map((p) => (
                  <PartyMark key={p.id} logoUrl={p.logoUrl} shortName={p.shortName} color={p.color} size={36} className="rounded-full border border-line ring-2 ring-white" />
                ))}
              </div>
            </Link>

            {[
              {
                href: "/bandingkan",
                icon: ArrowLeftRight,
                title: "Bandingkan",
                desc: "Sandingkan beberapa profil: jabatan, partai, pendidikan, dan janji.",
              },
              {
                href: "/quiz",
                icon: ListChecks,
                title: "Kuis literasi",
                desc: "Uji pemahamanmu soal pemilu dan sistem politik dalam lima menit.",
              },
            ].map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                className="group flex flex-col rounded-[24px] border border-line bg-white p-6 transition-colors hover:border-line-strong lg:col-span-2"
              >
                <div className="flex items-start justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-sunken text-ink">
                    <tool.icon className="h-5 w-5" />
                  </span>
                  <ArrowRight className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-sage" />
                </div>
                <h3 className="mt-6 text-[17px] font-semibold text-ink">{tool.title}</h3>
                <p className="mt-1 text-[13.5px] leading-relaxed text-ink-soft">{tool.desc}</p>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* ============================== ARTIKEL */}
      <section className="py-20 sm:py-24">
        <Container className="space-y-10">
          <SectionHeading
            eyebrow="Literasi politik"
            title="Bacaan singkat untuk pemilih."
            action={<ArrowLink href="/literasi">Artikel &amp; glosarium</ArrowLink>}
          />
          <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
            {leadArticle && (
              <Link
                href={`/literasi/${leadArticle.slug}`}
                className="group relative flex min-h-[320px] flex-col justify-between overflow-hidden rounded-[24px] border border-line bg-white p-7 sm:p-9"
              >
                <div aria-hidden className="absolute inset-0 bg-grid opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
                <div className="relative flex items-center gap-3 text-[12.5px] text-ink-muted">
                  <span className="rounded-full bg-gold-50 px-2.5 py-1 font-semibold text-sage">{leadArticle.category}</span>
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="h-3.5 w-3.5" /> {leadArticle.readTime} menit baca
                  </span>
                </div>
                <div className="relative">
                  <h3 className="font-display text-[30px] font-medium leading-[1.1] tracking-tight text-ink transition-colors group-hover:text-sage sm:text-[36px]">
                    {leadArticle.title}
                  </h3>
                  <p className="mt-3 line-clamp-3 max-w-xl text-[14.5px] leading-relaxed text-ink-soft">{leadArticle.excerpt}</p>
                  <span className="mt-6 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
                    Baca artikel <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            )}
            <ul className="flex flex-col divide-y divide-line rounded-[24px] border border-line bg-white">
              {moreArticles.map((article, i) => (
                <li key={article.id} className="flex-1">
                  <Link href={`/literasi/${article.slug}`} className="group flex h-full items-start gap-5 p-6">
                    <span className="font-mono text-[12px] text-ink-muted">0{i + 2}</span>
                    <span className="min-w-0 flex-1">
                      <span className="text-[12px] font-semibold text-sage">{article.category}</span>
                      <span className="mt-1 block font-display text-[19px] font-medium leading-snug tracking-tight text-ink transition-colors group-hover:text-sage">
                        {article.title}
                      </span>
                      <span className="mt-1.5 block text-[12.5px] text-ink-muted">{article.readTime} menit baca</span>
                    </span>
                    <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-ink-muted transition-colors group-hover:text-sage" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </section>
    </div>
  );
}

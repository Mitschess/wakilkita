"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Hand,
  Megaphone,
  MessageCircleQuestion,
  Scale,
  ScanSearch,
} from "lucide-react";
import SimulasiTPS from "@/components/literacy/SimulasiTPS";
import type { GuideItem } from "@/lib/quiz";
import { Card, Container, PageHeader, Tabs, buttonClass, cx } from "@/components/ui/kit";

type TabId = "panduan" | "simulasi" | "hoaks" | "faq";

const TABS: { id: TabId; label: string }[] = [
  { id: "panduan", label: "Langkah memilih" },
  { id: "simulasi", label: "Simulasi TPS" },
  { id: "hoaks", label: "Anti-hoaks" },
  { id: "faq", label: "FAQ merantau" },
];

type Step = {
  title: string;
  body: string;
  image: string;
  extra?: React.ReactNode;
  actions: { label: string; href?: string; tab?: TabId; external?: boolean; primary?: boolean }[];
};

const STEPS: Step[] = [
  {
    title: "Pastikan kamu terdaftar di DPT",
    body: "Cek Daftar Pemilih Tetap memakai NIK. Catat kabupaten/kota dan kecamatan tempatmu terdaftar — ini menentukan daerah pemilihanmu.",
    image: "/images/assets/cek_dpt.png",
    actions: [{ label: "Cek DPT online", href: "https://cekdptonline.kpu.go.id/", external: true, primary: true }],
  },
  {
    title: "Kenali daerah pemilihan (dapil)",
    body: "Dapil menentukan siapa saja calon yang muncul di surat suaramu. Tiap jenis pemilihan punya dasar wilayah yang berbeda:",
    image: "/images/assets/dapil.png",
    extra: (
      <dl className="grid gap-2 sm:grid-cols-2">
        {[
          ["DPR RI", "Gabungan kabupaten/kota"],
          ["DPRD provinsi", "Gabungan kabupaten/kota"],
          ["DPRD kab/kota", "Gabungan kecamatan"],
          ["DPD", "Satu provinsi"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-white px-4 py-3">
            <dt className="text-[13px] font-semibold text-ink">{k}</dt>
            <dd className="text-[12.5px] text-ink-muted">{v}</dd>
          </div>
        ))}
      </dl>
    ),
    actions: [{ label: "Lihat wakil per dapil", href: "/kandidat?jabatan=anggota_dpr", primary: true }],
  },
  {
    title: "Pelajari calon yang bisa kamu pilih",
    body: "Bandingkan rekam jejak, partai, dan program para calon di dapilmu. Gunakan sumber resmi KPU dan periksa ulang klaim kampanye.",
    image: "/images/assets/list_caleg.png",
    actions: [
      { label: "Info Pemilu KPU", href: "https://infopemilu.kpu.go.id/", external: true, primary: true },
      { label: "Bandingkan profil", href: "/bandingkan" },
    ],
  },
  {
    title: "Datang ke TPS dan mencoblos dengan sah",
    body: "Bawa KTP-el dan undangan (C6). Coblos satu kali di dalam kotak calon atau partai — coblosan di luar kotak bisa membuat suara tidak sah.",
    image: "/images/assets/hari_pemilu.png",
    actions: [{ label: "Coba simulasi TPS", tab: "simulasi", primary: true }],
  },
  {
    title: "Merantau? Urus pindah memilih",
    body: "Di luar kota saat hari pemungutan suara? Kamu tetap bisa memilih lewat prosedur pindah memilih (formulir A5) sebelum batas waktunya.",
    image: "/images/assets/merantau.png",
    actions: [{ label: "Baca FAQ merantau", tab: "faq", primary: true }],
  },
];

const TIP_ICONS = [Hand, ScanSearch, Scale, MessageCircleQuestion, Megaphone];

const FAQ = [
  {
    q: "Apakah saya bisa memilih jika sedang di luar kota?",
    a: "Bisa. Urus surat pindah memilih (formulir A5) di PPS/KPU kabupaten/kota asal atau tujuan sebelum batas waktu yang ditetapkan KPU.",
  },
  {
    q: "Surat suara apa yang saya dapat jika pindah memilih?",
    a: "Tergantung jarak pindahmu. Pindah antarprovinsi biasanya hanya mendapat surat suara presiden–wakil presiden; pindah antarkabupaten/kota dalam satu provinsi mendapat surat suara presiden dan DPD. Rincian terbaru selalu mengikuti peraturan KPU.",
  },
  {
    q: "Apa syarat mengurus pindah memilih?",
    a: "KTP-el atau KK, ditambah bukti alasan pindah — misalnya surat tugas kerja, surat keterangan aktif kuliah, atau surat rawat inap.",
  },
  {
    q: "Bagaimana jika saya bekerja atau kuliah di luar negeri?",
    a: "Daftar melalui PPLN di kedutaan/konsulat setempat untuk memilih di TPS luar negeri, kotak suara keliling, atau lewat pos.",
  },
];

function Illustration({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <div className={cx("relative overflow-hidden rounded-[22px] bg-gradient-to-br from-gold-50 to-cream", className)}>
      <Image src={src} alt={alt} fill sizes="(min-width: 1024px) 320px, 90vw" className="object-contain p-4" />
    </div>
  );
}

export default function Pemilu101Client({
  antiHoaxTips,
  guidesError,
}: {
  antiHoaxTips: GuideItem[];
  guidesError?: string;
}) {
  const [tab, setTab] = useState<TabId>("panduan");
  const go = (t: TabId) => {
    setTab(t);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen pb-20">
      <PageHeader
        crumbs={[{ label: "Beranda", href: "/" }, { label: "Panduan pemilu" }]}
        eyebrow="Pemilu 101"
        title={
          <>
            Dari nol sampai <em className="text-sage">bilik suara</em>.
          </>
        }
        description="Kursus kilat memahami pemilu: cek DPT, kenali dapil, pelajari calon, lalu mencoblos dengan sah — plus cara menangkal hoaks."
        aside={
          <div className="relative hidden h-[220px] w-[300px] lg:block">
            <Image src="/images/assets/pemilih-muda-perempuan.png" alt="" fill sizes="300px" className="object-contain" priority />
          </div>
        }
      >
        <Tabs items={TABS} value={tab} onChange={setTab} />
      </PageHeader>

      <Container className="py-10">
        {guidesError && (
          <div className="mb-6 flex items-start gap-2.5 rounded-2xl border border-partial/40 bg-partial/10 px-4 py-3 text-xs text-ink">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-partial" />
            <span>{guidesError}</span>
          </div>
        )}
        <div key={tab} className="animate-fade-in">
          {tab === "panduan" && (
            <div className="space-y-16">
              <section className="grid gap-4 md:grid-cols-2">
                {[
                  {
                    img: "/images/assets/bingung.png",
                    title: "Masih bingung soal pemilu",
                    body: "Tenang. Mulai dari lima langkah dasar di bawah — siapa yang dipilih, di mana, dan bagaimana.",
                    cta: "Mulai dari langkah 1",
                    onClick: () => document.getElementById("langkah")?.scrollIntoView({ behavior: "smooth" }),
                  },
                  {
                    img: "/images/assets/tahu.png",
                    title: "Sudah lumayan paham",
                    body: "Naik level: latih kebiasaan memeriksa informasi sebelum membagikannya menjelang pemilu.",
                    cta: "Ke panduan anti-hoaks",
                    onClick: () => go("hoaks"),
                  },
                ].map((c) => (
                  <Card key={c.title} className="grid items-center gap-5 p-5 sm:grid-cols-[160px_1fr]">
                    <Illustration src={c.img} alt="" className="aspect-square" />
                    <div>
                      <h2 className="font-display text-[24px] font-medium leading-tight text-ink">{c.title}</h2>
                      <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{c.body}</p>
                      <button type="button" onClick={c.onClick} className={cx(buttonClass.outline, "mt-4")}>
                        {c.cta} <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </Card>
                ))}
              </section>

              <section id="langkah" className="scroll-mt-24 space-y-8">
                <div className="max-w-2xl">
                  <p className="eyebrow text-sage">Lima langkah</p>
                  <h2 className="mt-2 font-display text-[32px] font-medium leading-tight tracking-tight text-ink sm:text-[40px]">
                    Menjadi pemilih yang siap.
                  </h2>
                </div>
                <ol className="space-y-4">
                  {STEPS.map((step, i) => (
                    <li key={step.title}>
                      <Card className="grid gap-6 p-5 sm:p-7 md:grid-cols-[64px_1fr_260px] md:items-center">
                        <span className="font-display text-[44px] font-medium leading-none text-sage/80 tabular-nums">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <div className="space-y-3">
                          <h3 className="font-display text-[24px] font-medium leading-snug tracking-tight text-ink">{step.title}</h3>
                          <p className="text-[14.5px] leading-relaxed text-ink-soft">{step.body}</p>
                          {step.extra}
                          <div className="flex flex-wrap gap-2 pt-1">
                            {step.actions.map((a) =>
                              a.tab ? (
                                <button key={a.label} type="button" onClick={() => go(a.tab!)} className={a.primary ? buttonClass.primary : buttonClass.outline}>
                                  {a.label} <ArrowRight className="h-4 w-4" />
                                </button>
                              ) : a.external ? (
                                <a key={a.label} href={a.href} target="_blank" rel="noopener noreferrer" className={a.primary ? buttonClass.primary : buttonClass.outline}>
                                  {a.label} <ArrowUpRight className="h-4 w-4" />
                                </a>
                              ) : (
                                <Link key={a.label} href={a.href!} className={a.primary ? buttonClass.primary : buttonClass.outline}>
                                  {a.label} <ArrowRight className="h-4 w-4" />
                                </Link>
                              ),
                            )}
                          </div>
                        </div>
                        <Illustration src={step.image} alt={step.title} className="aspect-[4/3]" />
                      </Card>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="relative overflow-hidden rounded-[30px] bg-ink-glow p-7 text-cream sm:p-10">
                <div className="aurora opacity-50" aria-hidden />
                <div className="relative grid items-center gap-8 md:grid-cols-[1fr_340px]">
                  <div className="space-y-4">
                    <p className="eyebrow text-signal">Interaktif</p>
                    <h2 className="font-display text-[32px] font-medium leading-tight sm:text-[42px]">Latihan dulu sebelum hari-H.</h2>
                    <p className="max-w-lg text-[15px] leading-relaxed text-brand-300">
                      Datang ke TPS, tunjukkan KTP, masuk bilik suara, mencoblos, lalu celup jari ke tinta — semuanya dalam simulasi singkat.
                    </p>
                    <button type="button" onClick={() => go("simulasi")} className="inline-flex items-center gap-2 rounded-full bg-cream px-6 py-3 text-[14px] font-semibold text-ink hover:bg-white">
                      Mulai simulasi <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="relative aspect-[4/3] rounded-[22px] bg-white/[0.06]">
                    <Image src="/images/assets/simulasi_TPS.png" alt="Ilustrasi simulasi TPS" fill sizes="340px" className="object-contain p-4" />
                  </div>
                </div>
              </section>

              <section className="space-y-8">
                <div className="max-w-2xl">
                  <p className="eyebrow text-sage">Kenali lembaganya</p>
                  <h2 className="mt-2 font-display text-[32px] font-medium leading-tight tracking-tight text-ink sm:text-[40px]">
                    Mengurus negara itu kerja kelompok.
                  </h2>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  {[
                    {
                      img: "/images/assets/kandidat-kepala-daerah.png",
                      tag: "Partai politik",
                      title: "Sebenarnya partai politik itu ngapain?",
                      body: "Menyerap aspirasi, mengader calon pemimpin, dan ikut menyusun kebijakan publik.",
                      href: "/partai",
                    },
                    {
                      img: "/images/assets/kandidat-legislatif.png",
                      tag: "Eksekutif",
                      title: "Apa tugas presiden dan kepala daerah?",
                      body: "Menjalankan undang-undang dan pemerintahan, dengan batas wewenang yang diatur konstitusi.",
                      href: "/kandidat?jabatan=gubernur",
                    },
                    {
                      img: "/images/assets/kandidat_perempuan.png",
                      tag: "Legislatif",
                      title: "Apa tugas DPR dan DPD?",
                      body: "Membuat undang-undang, menyusun anggaran bersama pemerintah, dan mengawasi jalannya pemerintahan.",
                      href: "/kandidat?jabatan=anggota_dpr",
                    },
                  ].map((c) => (
                    <Link key={c.title} href={c.href} className="group flex flex-col rounded-[24px] border border-line bg-white p-4 transition-colors hover:border-line-strong">
                      <Illustration src={c.img} alt="" className="aspect-[16/10]" />
                      <div className="flex flex-1 flex-col px-2 pb-2 pt-5">
                        <span className="text-[12px] font-semibold text-sage">{c.tag}</span>
                        <h3 className="mt-1.5 font-display text-[20px] font-medium leading-snug text-ink group-hover:text-sage">{c.title}</h3>
                        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{c.body}</p>
                        <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[13px] font-semibold text-ink">
                          Jelajahi <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            </div>
          )}

          {tab === "simulasi" && <SimulasiTPS />}

          {tab === "hoaks" && (
            <div className="space-y-6">
              <Card className="relative overflow-hidden bg-brand-800 p-7 text-cream sm:p-10">
                <div aria-hidden className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-sage/40 blur-3xl" />
                <p className="eyebrow relative text-signal">Jeda dulu</p>
                <h2 className="relative mt-3 max-w-2xl font-display text-[30px] font-medium leading-tight sm:text-[40px]">
                  Lima kebiasaan sebelum membagikan informasi politik.
                </h2>
                <p className="relative mt-3 max-w-xl text-[15px] leading-relaxed text-brand-300">
                  Kabar politik bergerak cepat di media sosial. Sebelum terbawa emosi dan menekan tombol bagikan, lakukan ini dulu.
                </p>
              </Card>
              {antiHoaxTips.length === 0 ? (
                <Card className="p-6 text-sm text-ink-muted">
                  Data panduan anti-hoaks belum tersedia di Supabase.
                </Card>
              ) : (
                <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {antiHoaxTips.map((tip, i) => {
                    const Icon = TIP_ICONS[i] ?? ScanSearch;
                    const [head, ...restTitle] = tip.title.split("—");
                    return (
                      <Card as="li" key={tip.id} className="p-6">
                        <div className="flex items-center justify-between">
                          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gold-50 text-sage">
                            <Icon className="h-5 w-5" />
                          </span>
                          <span className="font-mono text-[12px] text-ink-muted">0{i + 1}</span>
                        </div>
                        <p className="mt-5 text-[12px] font-semibold uppercase tracking-wide text-sage">{head.trim()}</p>
                        <h3 className="mt-1 font-display text-[20px] font-medium leading-snug text-ink">{(restTitle.join("—") || head).trim()}</h3>
                        <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{tip.description}</p>
                      </Card>
                    );
                  })}
                  <li className="flex flex-col justify-between rounded-[22px] border border-dashed border-line-strong p-6">
                    <div>
                      <h3 className="font-display text-[20px] font-medium text-ink">Menemukan kabar mencurigakan?</h3>
                      <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">Telusuri lewat situs cek fakta independen sebelum mempercayainya.</p>
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <a href="https://turnbackhoax.id" target="_blank" rel="noopener noreferrer" className={buttonClass.primary}>
                        TurnBackHoax <ArrowUpRight className="h-4 w-4" />
                      </a>
                      <a href="https://cekfakta.com" target="_blank" rel="noopener noreferrer" className={buttonClass.outline}>
                        CekFakta <ArrowUpRight className="h-4 w-4" />
                      </a>
                    </div>
                  </li>
                </ol>
              )}
            </div>
          )}

          {tab === "faq" && (
            <div className="grid gap-8 lg:grid-cols-[1fr_320px] lg:items-start">
              <div className="space-y-3">
                {FAQ.map((f, i) => (
                  <details key={f.q} open={i === 0} className="group rounded-[22px] border border-line bg-white px-6 py-5 open:shadow-[0_18px_40px_-30px_rgba(18,19,23,0.4)]">
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-4 [&::-webkit-details-marker]:hidden">
                      <span className="font-display text-[19px] font-medium leading-snug text-ink">{f.q}</span>
                      <ChevronDown className="mt-1 h-5 w-5 shrink-0 text-ink-muted transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="mt-3 text-[14.5px] leading-relaxed text-ink-soft">{f.a}</p>
                  </details>
                ))}
              </div>
              <Card className="overflow-hidden">
                <Illustration src="/images/assets/merantau.png" alt="Ilustrasi pemilih yang merantau" className="aspect-[4/3] rounded-none" />
                <div className="p-5">
                  <h3 className="text-[15px] font-semibold text-ink">Butuh kepastian?</h3>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-ink-soft">Jadwal dan syarat pindah memilih ditetapkan KPU untuk tiap pemilu.</p>
                  <a href="https://www.kpu.go.id/" target="_blank" rel="noopener noreferrer" className={cx(buttonClass.outline, "mt-4")}>
                    Situs KPU <ArrowUpRight className="h-4 w-4" />
                  </a>
                </div>
              </Card>
            </div>
          )}
        </div>
      </Container>
    </div>
  );
}

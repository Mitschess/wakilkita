"use client";

import React, { useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Box, Check, Droplet, FileText, IdCard, PartyPopper, RotateCcw, Vote } from "lucide-react";
import { buttonClass, cx } from "@/components/ui/kit";

const STEPS = [
  { id: 1, title: "Registrasi", desc: "Serahkan KTP-el & undangan C6", icon: IdCard, image: "/images/assets/meja regis.png" },
  { id: 2, title: "Bilik suara", desc: "Coblos satu kali di surat suara", icon: Vote, image: "/images/assets/bilik_suara.png" },
  { id: 3, title: "Kotak & tinta", desc: "Masukkan surat suara, celup jari", icon: Droplet, image: "/images/assets/celup_tinta.png" },
] as const;

const PASLON = [
  { id: "paslon-1", num: "01", image: "/images/assets/paslon1.png" },
  { id: "paslon-2", num: "02", image: "/images/assets/paslon2.png" },
  { id: "paslon-3", num: "03", image: "/images/assets/paslon3.png" },
] as const;

export default function SimulasiTPS() {
  const [step, setStep] = useState(1);
  const [docsReady, setDocsReady] = useState(false);
  const [ballot, setBallot] = useState<string | null>(null);
  const [dropped, setDropped] = useState(false);
  const [inked, setInked] = useState(false);

  const done = (id: number) => (id === 1 ? docsReady : id === 2 ? Boolean(ballot) : dropped && inked);
  const finished = dropped && inked;
  const progress = Math.round(([docsReady, Boolean(ballot), dropped, inked].filter(Boolean).length / 4) * 100);
  const current = STEPS[step - 1];

  const reset = () => {
    setStep(1);
    setDocsReady(false);
    setBallot(null);
    setDropped(false);
    setInked(false);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr] lg:items-start">
      {/* Stepper */}
      <aside className="space-y-4 lg:sticky lg:top-24">
        <div className="rounded-[22px] border border-line bg-white p-5">
          <div className="flex items-center justify-between text-[12.5px]">
            <span className="text-ink-muted">Progres simulasi</span>
            <span className="font-mono font-semibold text-ink">{progress}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mist">
            <div className="h-full rounded-full bg-sage transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
          <ol className="mt-5 space-y-1">
            {STEPS.map((s) => {
              const active = s.id === step;
              const ok = done(s.id);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setStep(s.id)}
                    aria-current={active ? "step" : undefined}
                    className={cx(
                      "flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition-colors",
                      active ? "bg-brand-800 text-cream" : "hover:bg-surface-sunken",
                    )}
                  >
                    <span
                      className={cx(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                        ok ? "bg-verified text-white" : active ? "bg-white/10 text-signal" : "bg-surface-sunken text-ink-soft",
                      )}
                    >
                      {ok ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0">
                      <span className={cx("block text-[14px] font-semibold", active ? "text-cream" : "text-ink")}>{s.title}</span>
                      <span className={cx("block truncate text-[12px]", active ? "text-brand-300" : "text-ink-muted")}>{s.desc}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
        <button type="button" onClick={reset} className={cx(buttonClass.ghost, "w-full")}>
          <RotateCcw className="h-4 w-4" /> Ulang dari awal
        </button>
      </aside>

      {/* Konten langkah */}
      <section key={step} className="overflow-hidden rounded-[26px] border border-line bg-white animate-fade-in">
        <div className="relative aspect-[16/8] bg-gradient-to-br from-gold-50 to-cream sm:aspect-[21/8]">
          <Image src={current.image} alt={current.title} fill sizes="(min-width: 1024px) 760px, 100vw" className="object-contain p-5" />
          <span className="absolute left-5 top-5 rounded-full bg-white/90 px-3 py-1 font-mono text-[12px] text-ink shadow-sm">
            Langkah {step} dari 3
          </span>
        </div>

        <div className="space-y-6 p-6 sm:p-8">
          {step === 1 && (
            <>
              <div className="space-y-2">
                <h3 className="font-display text-[28px] font-medium leading-tight text-ink">Verifikasi identitas di meja pendaftaran</h3>
                <p className="max-w-2xl text-[14.5px] leading-relaxed text-ink-soft">
                  Serahkan undangan C6 dan KTP-el kepada petugas KPPS. Petugas mencocokkan namamu dengan DPT, lalu memintamu
                  menandatangani daftar hadir.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { label: "KTP-el / surat keterangan", icon: IdCard },
                  { label: "Formulir C6 (undangan)", icon: FileText },
                ].map((doc) => (
                  <div
                    key={doc.label}
                    className={cx(
                      "flex items-center gap-3 rounded-2xl border p-4 transition-colors",
                      docsReady ? "border-verified/40 bg-verified/5" : "border-line bg-cream/50",
                    )}
                  >
                    <span className={cx("flex h-10 w-10 items-center justify-center rounded-xl", docsReady ? "bg-verified text-white" : "bg-white text-ink-soft")}>
                      {docsReady ? <Check className="h-4 w-4" /> : <doc.icon className="h-4 w-4" />}
                    </span>
                    <span>
                      <span className="block text-[14px] font-semibold text-ink">{doc.label}</span>
                      <span className="text-[12px] text-ink-muted">{docsReady ? "Sudah diserahkan" : "Dokumen wajib"}</span>
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
                <button type="button" onClick={() => setDocsReady(true)} disabled={docsReady} className={docsReady ? buttonClass.outline : buttonClass.accent}>
                  {docsReady ? (
                    <>
                      <Check className="h-4 w-4" /> Dokumen diserahkan
                    </>
                  ) : (
                    "Serahkan dokumen ke KPPS"
                  )}
                </button>
                <button type="button" disabled={!docsReady} onClick={() => setStep(2)} className={buttonClass.primary}>
                  Ke bilik suara <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="space-y-2">
                <h3 className="font-display text-[28px] font-medium leading-tight text-ink">Mencoblos di bilik suara</h3>
                <p className="max-w-2xl text-[14.5px] leading-relaxed text-ink-soft">
                  Buka surat suara di dalam bilik. Coblos <strong className="font-semibold text-ink">satu kali</strong> pada nomor, foto,
                  atau nama pasangan calon. Coblosan di luar kotak bisa membuat suaramu tidak sah.
                </p>
              </div>
              <div className="rounded-[22px] border border-line bg-cream/60 p-4 sm:p-5">
                <p className="mb-4 text-center font-mono text-[11.5px] uppercase tracking-[0.2em] text-ink-muted">Surat suara · contoh</p>
                <div className="grid grid-cols-3 gap-3">
                  {PASLON.map((p) => {
                    const active = ballot === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setBallot(p.id)}
                        aria-pressed={active}
                        aria-label={`Coblos pasangan calon ${p.num}`}
                        className={cx(
                          "group relative overflow-hidden rounded-2xl border-2 bg-white transition-all",
                          active ? "border-sage shadow-lg" : "border-line hover:border-line-strong",
                        )}
                      >
                        <div className="relative aspect-[1/1.6]">
                          <Image src={p.image} alt="" fill sizes="(min-width: 1024px) 220px, 30vw" className="object-cover object-top" />
                        </div>
                        {active && (
                          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-sage py-2 text-[12px] font-semibold text-white">
                            <Check className="h-3.5 w-3.5" /> Tercoblos
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
                <button type="button" onClick={() => setStep(1)} className={buttonClass.ghost}>
                  <ArrowLeft className="h-4 w-4" /> Kembali
                </button>
                <button type="button" disabled={!ballot} onClick={() => setStep(3)} className={buttonClass.primary}>
                  Ke kotak suara <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="space-y-2">
                <h3 className="font-display text-[28px] font-medium leading-tight text-ink">Masukkan surat suara, lalu celup tinta</h3>
                <p className="max-w-2xl text-[14.5px] leading-relaxed text-ink-soft">
                  Lipat surat suara dan masukkan ke kotak sesuai warnanya. Setelah itu celupkan satu jari ke tinta sebagai tanda kamu
                  sudah menggunakan hak pilih.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setDropped(true)}
                  className={cx(
                    "flex flex-col items-center gap-3 rounded-[22px] border-2 p-7 text-center transition-colors",
                    dropped ? "border-verified/50 bg-verified/5" : "border-dashed border-line-strong hover:border-ink",
                  )}
                >
                  <span className={cx("flex h-14 w-14 items-center justify-center rounded-2xl", dropped ? "bg-verified text-white" : "bg-surface-sunken text-ink")}>
                    {dropped ? <Check className="h-6 w-6" /> : <Box className="h-6 w-6" />}
                  </span>
                  <span className="text-[15px] font-semibold text-ink">Kotak suara</span>
                  <span className="text-[13px] text-ink-muted">{dropped ? "Surat suara sudah masuk" : "Klik untuk memasukkan surat suara"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInked(true)}
                  className={cx(
                    "flex flex-col items-center gap-3 rounded-[22px] border-2 p-7 text-center transition-colors",
                    inked ? "border-sage/60 bg-gold-50" : "border-dashed border-line-strong hover:border-ink",
                  )}
                >
                  <span className={cx("flex h-14 w-14 items-center justify-center rounded-2xl", inked ? "bg-sage text-white" : "bg-surface-sunken text-ink")}>
                    <Droplet className="h-6 w-6" />
                  </span>
                  <span className="text-[15px] font-semibold text-ink">Tinta pemilu</span>
                  <span className="text-[13px] text-ink-muted">{inked ? "Jarimu sudah bertinta ungu" : "Klik untuk mencelup jari"}</span>
                </button>
              </div>

              {finished && (
                <div className="flex flex-col items-center gap-2 rounded-[22px] bg-brand-800 p-7 text-center text-cream animate-fade-in">
                  <PartyPopper className="h-7 w-7 text-signal" />
                  <h4 className="font-display text-[24px] font-medium">Simulasi selesai!</h4>
                  <p className="max-w-md text-[14px] text-brand-300">Kamu sudah menjalani seluruh proses di TPS. Di hari-H, langkahnya sama persis.</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
                <button type="button" onClick={() => setStep(2)} className={buttonClass.ghost}>
                  <ArrowLeft className="h-4 w-4" /> Kembali
                </button>
                <button type="button" onClick={reset} className={buttonClass.outline}>
                  <RotateCcw className="h-4 w-4" /> Ulang simulasi
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

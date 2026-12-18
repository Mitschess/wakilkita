"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, CornerDownLeft, Database, Globe, Search, Sparkles } from "lucide-react";
import { useDirectorySearch } from "@/components/search/useDirectorySearch";
import { avatarFallback, createInitialAvatar } from "@/lib/avatar";

const IndonesiaMap = dynamic(() => import("@/components/map/IndonesiaMap"), {
  ssr: false,
  loading: () => <div className="h-[260px] animate-pulse rounded-3xl bg-mist/60 sm:h-[360px]" />,
});

// ---------------------------------------------------------------- hero search

const EXAMPLES = ["Khofifah", "Bupati Jember", "Dapil Jawa Barat I", "Golkar"];

export function HeroSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const { results, loading } = useDirectorySearch(query, { enabled: focused || query.length > 0, people: 6, parties: 2 });
  const open = focused && query.trim().length > 0;

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setFocused(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const submit = () => {
    const item = active >= 0 ? results[active] : undefined;
    if (item) router.push(item.href);
    else if (query.trim()) router.push(`/kandidat?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div ref={boxRef} className="relative">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="group flex h-16 items-center gap-3 rounded-[20px] border border-line-strong bg-white pl-5 pr-2 shadow-[0_18px_40px_-24px_rgba(18,19,23,0.45)] transition focus-within:border-ink focus-within:shadow-[0_18px_48px_-20px_rgba(91,63,228,0.45)]"
      >
        <Search className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden />
        <label htmlFor="hero-search" className="sr-only">
          Cari pejabat
        </label>
        <input
          id="hero-search"
          value={query}
          autoComplete="off"
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => Math.min(i + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, -1));
            } else if (e.key === "Escape") {
              setFocused(false);
            }
          }}
          placeholder="Nama, kabupaten/kota, dapil, atau partai"
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ink placeholder:text-ink-muted focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex h-12 items-center gap-2 rounded-[14px] bg-brand-800 px-5 text-[14px] font-semibold text-cream transition-colors hover:bg-sage"
        >
          Cari
          <ArrowRight className="hidden h-4 w-4 sm:block" />
        </button>
      </form>

      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_30px_60px_-24px_rgba(18,19,23,0.4)] animate-fade-in">
          {loading ? (
            <p className="px-5 py-6 text-center text-[13.5px] text-ink-muted">Memuat direktori…</p>
          ) : results.length === 0 ? (
            <p className="px-5 py-6 text-center text-[13.5px] text-ink-muted">
              Tidak ada yang cocok. Tekan Enter untuk mencari di direktori.
            </p>
          ) : (
            <ul className="max-h-[360px] overflow-y-auto p-2">
              {results.map((item, i) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onMouseEnter={() => setActive(i)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${i === active ? "bg-gold-50" : "hover:bg-surface-sunken"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.image}
                      alt=""
                      className={`h-10 w-10 shrink-0 bg-mist ${item.group === "Partai" ? "rounded-lg object-contain p-1" : "rounded-full object-cover object-top"}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-ink">{item.title}</span>
                      <span className="block truncate text-[12.5px] text-ink-muted">{item.subtitle}</span>
                    </span>
                    {i === active ? (
                      <CornerDownLeft className="h-4 w-4 text-sage" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4 text-ink-muted" />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href={`/kandidat?q=${encodeURIComponent(query.trim())}`}
            className="flex items-center justify-between border-t border-line bg-surface-sunken px-5 py-3 text-[13px] font-medium text-ink-soft hover:text-ink"
          >
            Lihat semua hasil untuk &ldquo;{query.trim()}&rdquo;
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-ink-muted">Contoh:</span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => {
              setQuery(ex);
              setFocused(true);
            }}
            className="rounded-full border border-line bg-white px-3 py-1 text-ink-soft transition-colors hover:border-ink hover:text-ink"
          >
            {ex}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- assistant preview

export interface AssistantDemo {
  name: string;
  slug: string;
  photoUrl?: string;
  party: string;
  title: string;
  since?: string;
}

export function AssistantPreview({ demo }: { demo: AssistantDemo }) {
  return (
    <div className="relative">
      <div className="absolute -inset-4 rounded-[36px] bg-sage/25 blur-3xl" aria-hidden />
      <div className="glow-border relative rounded-[26px] border border-white/10 bg-brand-900/70 p-5 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sage text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-cream">Asisten Politrack</p>
              <p className="text-[11px] text-brand-400">Data internal + Wikipedia</p>
            </div>
          </div>
          <span className="flex items-center gap-1.5 rounded-full bg-signal/10 px-2.5 py-1 text-[10.5px] font-semibold text-signal">
            <span className="h-1.5 w-1.5 rounded-full bg-signal" /> Tanpa API berbayar
          </span>
        </div>

        <div className="space-y-4 pt-5">
          <div className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-sage px-4 py-2.5 text-[13.5px] text-white">
            Siapa gubernur Jawa Timur?
          </div>
          <div className="max-w-[94%] space-y-3 rounded-2xl rounded-bl-md bg-white/[0.06] px-4 py-3 text-[13.5px] leading-relaxed text-brand-200">
            <p>
              <span className="font-semibold text-cream">{demo.name}</span> adalah {demo.title}
              {demo.since ? ` sejak ${demo.since}` : ""}, diusung {demo.party}.
            </p>
            <Link
              href={`/kandidat/${demo.slug}`}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 transition-colors hover:border-white/25"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={demo.photoUrl || createInitialAvatar(demo.name)}
                onError={avatarFallback(demo.name)}
                alt=""
                className="h-11 w-11 rounded-lg bg-white/10 object-cover object-top"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-cream">{demo.name}</span>
                <span className="block truncate text-[11.5px] text-brand-400">{demo.title}</span>
              </span>
              <ArrowRight className="h-4 w-4 text-brand-300" />
            </Link>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10.5px] text-brand-300">
                <Database className="h-3 w-3" /> Direktori pejabat
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10.5px] text-brand-300">
                <Globe className="h-3 w-3" /> id.wikipedia.org
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 pl-1">
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-400" />
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-400" />
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-400" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- map

// Peta beranda: klik provinsi langsung membuka direktori yang sudah tersaring
export function HomeMap({ provinceCounts }: { provinceCounts: Record<string, number> }) {
  const router = useRouter();
  return (
    <IndonesiaMap
      provinceCounts={provinceCounts}
      onProvinceSelect={(province) => {
        if (province) router.push(`/kandidat?provinsi=${encodeURIComponent(province)}`);
      }}
      className="overflow-hidden rounded-3xl border border-line bg-cream"
    />
  );
}

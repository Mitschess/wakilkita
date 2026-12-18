"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CornerDownLeft, Search, X } from "lucide-react";
import { useDirectorySearch, type SearchResult } from "@/components/search/useDirectorySearch";

type ResultItem = SearchResult;

const PAGES: ResultItem[] = [
  { id: "pg-kandidat", group: "Halaman", title: "Direktori pejabat & kandidat", subtitle: "Gubernur, bupati, wali kota, DPR RI", href: "/kandidat" },
  { id: "pg-asisten", group: "Halaman", title: "Tanya asisten", subtitle: "Jawaban dari data internal & Wikipedia", href: "/asisten" },
  { id: "pg-partai", group: "Halaman", title: "Partai politik", href: "/partai" },
  { id: "pg-bandingkan", group: "Halaman", title: "Bandingkan kandidat", href: "/bandingkan" },
  { id: "pg-isu", group: "Halaman", title: "Isu strategis", href: "/isu" },
  { id: "pg-pemilu", group: "Halaman", title: "Panduan pemilu & simulasi TPS", href: "/pemilu-101" },
  { id: "pg-literasi", group: "Halaman", title: "Literasi & glosarium", href: "/literasi" },
  { id: "pg-kuis", group: "Halaman", title: "Kuis literasi politik", href: "/quiz" },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

// Palet pencarian global (Ctrl/⌘ + K). Data dimuat saat palet pertama kali dibuka
// agar halaman lain tidak ikut membawa 1.100+ profil.
export function CommandSearch({ open, onClose }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const { results, loading } = useDirectorySearch(query, { enabled: open, pages: PAGES });

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 30);
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(id);
      document.body.style.overflow = "";
    };
  }, [open]);

  const go = useCallback(
    (item?: ResultItem) => {
      if (!item) {
        if (query.trim()) router.push(`/kandidat?q=${encodeURIComponent(query.trim())}`);
      } else {
        router.push(item.href);
      }
      onClose();
      setQuery("");
    },
    [query, router, onClose],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[active]);
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Pencarian cepat">
      <button
        type="button"
        aria-label="Tutup pencarian"
        onClick={onClose}
        className="absolute inset-0 bg-brand-900/45 backdrop-blur-sm animate-fade-in"
      />
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-white shadow-2xl animate-reveal">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Cari nama, jabatan, kabupaten, dapil, partai…"
            className="h-14 w-full bg-transparent text-[15px] text-ink placeholder:text-ink-muted/80 outline-none"
          />
          <button type="button" onClick={onClose} className="rounded-md p-1 text-ink-muted hover:bg-mist" aria-label="Tutup">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-2">
          {query && loading && (
            <p className="px-3 py-6 text-center text-sm text-ink-muted">Memuat direktori…</p>
          )}
          {results.length === 0 && !loading && (
            <p className="px-3 py-6 text-center text-sm text-ink-muted">
              Tidak ada hasil. Tekan Enter untuk mencari di direktori.
            </p>
          )}
          {results.map((item, i) => {
            const header = i === 0 || results[i - 1].group !== item.group ? item.group : null;
            return (
              <React.Fragment key={item.id}>
                {header && <p className="eyebrow px-3 pb-1 pt-3 text-ink-muted">{header}</p>}
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(item)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    i === active ? "bg-gold-50" : "hover:bg-surface-sunken"
                  }`}
                >
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.image}
                      alt=""
                      className={`h-9 w-9 shrink-0 bg-mist ${item.group === "Partai" ? "rounded-lg object-contain p-1" : "rounded-full object-cover object-top"}`}
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-sunken text-ink-muted">
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
                    {item.subtitle && <span className="block truncate text-xs text-ink-muted">{item.subtitle}</span>}
                  </span>
                  {i === active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-sage" aria-hidden />}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-surface-sunken px-4 py-2.5 text-[11px] text-ink-muted">
          <span>↑↓ pilih · Enter buka · Esc tutup</span>
          <span>1.100+ profil pejabat</span>
        </div>
      </div>
    </div>
  );
}

// Hook untuk membuka palet dengan Ctrl/⌘ + K dari mana saja
export function useCommandShortcut(onOpen: () => void) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpen();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onOpen]);
}

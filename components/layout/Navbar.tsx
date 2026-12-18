"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, Search, Sparkles, X } from "lucide-react";
import { CommandSearch, useCommandShortcut } from "@/components/search/CommandSearch";

export const OPEN_SEARCH_EVENT = "politrack:open-search";

export function openGlobalSearch() {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}

const navItems = [
  { label: "Direktori", href: "/kandidat" },
  { label: "Partai", href: "/partai" },
  { label: "Bandingkan", href: "/bandingkan" },
  { label: "Isu", href: "/isu" },
  { label: "Panduan Pemilu", href: "/pemilu-101" },
  { label: "Literasi", href: "/literasi" },
];

export const Navbar: React.FC = () => {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const openSearch = useCallback(() => setSearchOpen(true), []);
  useCommandShortcut(openSearch);

  useEffect(() => {
    window.addEventListener(OPEN_SEARCH_EVENT, openSearch);
    return () => window.removeEventListener(OPEN_SEARCH_EVENT, openSearch);
  }, [openSearch]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isActive = (path: string) => pathname.startsWith(path);

  return (
    <>
      <header className="sticky top-0 z-50 w-full px-3 pt-3 sm:px-4">
        <div
          className={`mx-auto flex h-14 max-w-6xl items-center gap-3 rounded-full border pl-3 pr-2 transition-all duration-300 ${
            scrolled
              ? "border-line bg-white/85 shadow-[0_10px_30px_-12px_rgba(18,19,23,0.25)] backdrop-blur-xl"
              : "border-line/70 bg-white/70 backdrop-blur-md"
          }`}
        >
          <Link href="/" className="flex shrink-0 items-center gap-2 pl-1" onClick={() => setMobileOpen(false)}>
            <Image src="/logo-wakilkita.png" alt="" width={28} height={28} className="h-7 w-auto" priority />
            <span className="font-display text-[19px] font-semibold tracking-tight text-ink">
              WakilKita
            </span>
          </Link>

          <nav className="ml-4 hidden items-center gap-0.5 lg:flex" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition-colors ${
                    active ? "bg-brand-800 text-cream" : "text-ink-soft hover:bg-mist hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={openSearch}
              className="group hidden h-10 items-center gap-2 rounded-full border border-line bg-surface-sunken pl-3.5 pr-2 text-[13px] text-ink-muted transition-colors hover:border-line-strong hover:text-ink sm:flex"
            >
              <Search className="h-4 w-4" aria-hidden />
              <span className="hidden md:inline">Cari pejabat…</span>
              <kbd className="ml-2 hidden rounded-md border border-line bg-white px-1.5 py-0.5 font-mono text-[10px] text-ink-muted md:inline">
                Ctrl K
              </kbd>
            </button>
            <button
              type="button"
              onClick={openSearch}
              className="flex h-10 w-10 items-center justify-center rounded-full text-ink-soft hover:bg-mist sm:hidden"
              aria-label="Cari"
            >
              <Search className="h-[18px] w-[18px]" />
            </button>

            <Link
              href="/asisten"
              className={`hidden h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-semibold transition-all sm:inline-flex ${
                isActive("/asisten")
                  ? "bg-sage text-white"
                  : "bg-brand-800 text-cream hover:bg-brand-700"
              }`}
            >
              <Sparkles className="h-4 w-4" aria-hidden />
              Tanya Asisten
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-ink-soft hover:bg-mist lg:hidden"
              aria-label={mobileOpen ? "Tutup menu" : "Buka menu"}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="mx-auto mt-2 max-w-6xl rounded-3xl border border-line bg-white/95 p-2 shadow-xl backdrop-blur-xl animate-fade-in lg:hidden">
            {[{ label: "Beranda", href: "/" }, ...navItems].map((item) => {
              const active = item.href === "/" ? pathname === "/" : isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`block rounded-2xl px-4 py-3 text-[15px] font-medium ${
                    active ? "bg-surface-sunken text-ink" : "text-ink-soft hover:bg-surface-sunken"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/asisten"
              onClick={() => setMobileOpen(false)}
              className="mt-1 flex items-center justify-center gap-2 rounded-2xl bg-brand-800 px-4 py-3 text-[15px] font-semibold text-cream"
            >
              <Sparkles className="h-4 w-4" /> Tanya Asisten
            </Link>
          </div>
        )}
      </header>

      <CommandSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
};

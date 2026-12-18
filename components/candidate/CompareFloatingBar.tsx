"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, X } from "lucide-react";
import { useCompare } from "@/lib/context/CompareContext";
import { avatarFallback, createInitialAvatar } from "@/lib/avatar";

/** Dok banding global: muncul saat ada profil yang ditandai "+" di kartu. */
export function CompareFloatingBar() {
  const pathname = usePathname();
  const { selectedIds, selectedCandidates, removeCandidate, clearAll } = useCompare();

  // Halaman /bandingkan punya baki pilihan sendiri
  if (selectedIds.length === 0 || pathname === "/bandingkan") return null;

  const href = `/bandingkan?${selectedIds.map((id, i) => `c${i + 1}=${id}`).join("&")}`;
  const ready = selectedIds.length >= 2;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
      <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-line bg-white/95 p-2 pl-3 shadow-lift backdrop-blur-xl animate-slide-in-bottom">
        <div className="flex -space-x-2">
          {selectedCandidates.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => removeCandidate(c.id)}
              title={`Hapus ${c.name}`}
              className="group relative h-10 w-10 overflow-hidden rounded-full border-2 border-white bg-mist"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={c.photoUrl || createInitialAvatar(c.name)}
                onError={avatarFallback(c.name)}
                alt={c.name}
                className="h-full w-full object-cover object-top"
              />
              <span className="absolute inset-0 hidden items-center justify-center bg-ink/60 text-white group-hover:flex">
                <X className="h-3.5 w-3.5" />
              </span>
            </button>
          ))}
          {Array.from({ length: Math.max(0, 2 - selectedIds.length) }).map((_, i) => (
            <span key={i} className="h-10 w-10 rounded-full border-2 border-dashed border-line-strong bg-white" />
          ))}
        </div>
        <p className="hidden text-[13px] text-ink-soft sm:block">
          <strong className="font-semibold text-ink">{selectedIds.length}</strong>/4 dipilih
        </p>
        {ready ? (
          <Link
            href={href}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand-800 px-4 text-[13px] font-semibold text-cream transition-colors hover:bg-sage"
          >
            Bandingkan <ArrowRight className="h-4 w-4" />
          </Link>
        ) : (
          <span className="inline-flex h-10 items-center rounded-full bg-surface-sunken px-4 text-[13px] text-ink-muted">
            Pilih 1 lagi
          </span>
        )}
        <button
          type="button"
          onClick={clearAll}
          aria-label="Hapus semua pilihan"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-surface-sunken hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

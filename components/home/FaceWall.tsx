"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import type { Candidate } from "@/lib/types";
import { OFFICE_KIND_LABELS } from "@/lib/data/officials";
import { avatarFallback, createInitialAvatar } from "@/lib/avatar";

// Dinding wajah pejabat di hero beranda:
// - Auto-scroll 60/120fps sub-pixel berbasis GPU `translate3d` (tanpa jitter scrollTop)
// - Tiap kolom bisa di-scroll manual (wheel / trackpad / sentuh) secara mandiri dengan inersia halus
// - Saat di-hover/fokus, scroll melambat mulus hingga berhenti & kartu aktif menonjol (smooth focus)

const COLUMN_SPEEDS = [24, -20, 28]; // px/detik (negatif = bergerak berlawanan arah)
const INITIAL_OFFSETS = [0.06, 0.48, 0.24]; // fraksi awal dari 1 siklus
const STRIP_SPEED = 28; // px/detik untuk strip horizontal mobile

function wrapOffset(value: number, size: number) {
  if (size <= 0) return 0;
  return ((value % size) + size) % size;
}

function normalizeWheelDelta(delta: number, mode: number) {
  if (mode === 1) return delta * 28; // DOM_DELTA_LINE
  if (mode === 2) return delta * 360; // DOM_DELTA_PAGE
  return delta; // DOM_DELTA_PIXEL
}

function regionOf(c: Candidate) {
  const o = c.currentOffice;
  if (!o) return c.constituency.name;
  if (o.kind === "anggota_dpr") return c.constituency.name;
  return o.region ?? o.province ?? c.constituency.province;
}

function FaceTile({
  person,
  lazy,
  decorative,
}: {
  person: Candidate;
  lazy?: boolean;
  decorative?: boolean;
}) {
  const kind = person.currentOffice?.kind;
  return (
    <Link
      href={`/kandidat/${person.slug}`}
      tabIndex={decorative ? -1 : undefined}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `${person.name}, ${regionOf(person)}`}
      draggable={false}
      className="face-tile group relative block aspect-[4/5] select-none overflow-hidden rounded-[18px] border border-line bg-gradient-to-b from-mist to-brand-200 focus-visible:outline-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={person.photoUrl || createInitialAvatar(person.name)}
        onError={avatarFallback(person.name)}
        alt={decorative ? "" : person.name}
        loading={lazy ? "lazy" : "eager"}
        decoding="async"
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.08] group-focus-visible:scale-[1.08]"
      />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 pb-3 pt-12 transition-colors duration-300 group-hover:from-black/92">
        {kind && (
          <span className="mb-1 inline-block rounded-full bg-white/92 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-ink shadow-xs transition-transform duration-300 ease-out group-hover:-translate-y-0.5">
            {OFFICE_KIND_LABELS[kind]}
          </span>
        )}
        <p className="truncate text-[12.5px] font-semibold leading-tight text-white transition-transform duration-300 ease-out group-hover:-translate-y-0.5">
          {person.name}
        </p>
        <p className="truncate text-[11px] text-white/75 transition-colors duration-300 group-hover:text-white/95">
          {regionOf(person)}
        </p>
      </div>
    </Link>
  );
}

export function FaceWall({ columns }: { columns: Candidate[][] }) {
  const colWrapRefs = useRef<(HTMLDivElement | null)[]>([]);
  const trackRefs = useRef<(HTMLDivElement | null)[]>([]);
  const copyRefs = useRef<(HTMLDivElement | null)[]>([]);

  const loopHeightRef = useRef<number[]>(columns.map(() => 0));
  const offsetRef = useRef<number[]>(columns.map(() => 0));
  const targetOffsetRef = useRef<number[]>(columns.map(() => 0));
  const initializedRef = useRef<boolean[]>(columns.map(() => false));
  const manualPauseUntilRef = useRef<number[]>(columns.map(() => 0));

  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);
  const speedFactorRef = useRef(1);

  useEffect(() => {
    const count = columns.length;

    const measure = () => {
      for (let i = 0; i < count; i++) {
        const copyEl = copyRefs.current[i];
        if (!copyEl) continue;
        const h = copyEl.offsetHeight;
        if (h <= 0) continue;
        loopHeightRef.current[i] = h;
        if (!initializedRef.current[i]) {
          const start = h * (INITIAL_OFFSETS[i % INITIAL_OFFSETS.length] ?? 0.1);
          offsetRef.current[i] = start;
          targetOffsetRef.current[i] = start;
          initializedRef.current[i] = true;
          const track = trackRefs.current[i];
          if (track) {
            track.style.transform = `translate3d(0, ${-start.toFixed(3)}px, 0)`;
          }
        }
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    copyRefs.current.forEach((el) => el && ro.observe(el));

    // Wheel & touch manual per kolom (non-passive agar halaman tidak ikut ter-scroll)
    const cleanups: (() => void)[] = [];
    for (let i = 0; i < count; i++) {
      const wrap = colWrapRefs.current[i];
      if (!wrap) continue;

      const onWheel = (e: WheelEvent) => {
        if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
        const h = loopHeightRef.current[i];
        if (h <= 0) return;
        e.preventDefault();
        const dy = normalizeWheelDelta(e.deltaY, e.deltaMode);
        targetOffsetRef.current[i] += dy * 0.9;
        manualPauseUntilRef.current[i] = performance.now() + 900;
      };

      let lastTouchY: number | null = null;
      const onTouchStart = (e: TouchEvent) => {
        lastTouchY = e.touches[0]?.clientY ?? null;
        manualPauseUntilRef.current[i] = performance.now() + 60_000;
      };
      const onTouchMove = (e: TouchEvent) => {
        if (lastTouchY === null) return;
        const y = e.touches[0]?.clientY ?? lastTouchY;
        const dy = lastTouchY - y;
        lastTouchY = y;
        if (Math.abs(dy) > 1) {
          e.preventDefault();
          targetOffsetRef.current[i] += dy * 1.15;
          manualPauseUntilRef.current[i] = performance.now() + 60_000;
        }
      };
      const onTouchEnd = () => {
        lastTouchY = null;
        manualPauseUntilRef.current[i] = performance.now() + 900;
      };

      wrap.addEventListener("wheel", onWheel, { passive: false });
      wrap.addEventListener("touchstart", onTouchStart, { passive: true });
      wrap.addEventListener("touchmove", onTouchMove, { passive: false });
      wrap.addEventListener("touchend", onTouchEnd, { passive: true });
      wrap.addEventListener("touchcancel", onTouchEnd, { passive: true });

      cleanups.push(() => {
        wrap.removeEventListener("wheel", onWheel);
        wrap.removeEventListener("touchstart", onTouchStart);
        wrap.removeEventListener("touchmove", onTouchMove);
        wrap.removeEventListener("touchend", onTouchEnd);
        wrap.removeEventListener("touchcancel", onTouchEnd);
      });
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      const isWallPaused = hoveredRef.current || focusedRef.current;
      const targetFactor = isWallPaused ? 0 : 1;
      // Deselerasi halus saat hover masuk, akselerasi lembut saat keluar
      const factorBlend = 1 - Math.exp(-dt * (isWallPaused ? 10 : 4.5));
      speedFactorRef.current += (targetFactor - speedFactorRef.current) * factorBlend;

      // Inersia halus mengikuti targetOffset (untuk wheel/trackpad)
      const followBlend = 1 - Math.exp(-dt * 12);

      for (let i = 0; i < count; i++) {
        const h = loopHeightRef.current[i];
        const track = trackRefs.current[i];
        if (!track || h <= 0) continue;

        const isManualPaused = now < manualPauseUntilRef.current[i];
        if (!isManualPaused && speedFactorRef.current > 0.001) {
          const speed = COLUMN_SPEEDS[i % COLUMN_SPEEDS.length] ?? 24;
          targetOffsetRef.current[i] += speed * speedFactorRef.current * dt;
        }

        offsetRef.current[i] +=
          (targetOffsetRef.current[i] - offsetRef.current[i]) * followBlend;

        const wrapped = wrapOffset(offsetRef.current[i], h);
        track.style.transform = `translate3d(0, ${-wrapped.toFixed(3)}px, 0)`;

        // Jaga agar angka offset tidak membengkak terlalu besar dalam sesi lama
        if (Math.abs(offsetRef.current[i]) > h * 100) {
          const diff = targetOffsetRef.current[i] - offsetRef.current[i];
          offsetRef.current[i] = wrapped;
          targetOffsetRef.current[i] = wrapped + diff;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      cleanups.forEach((fn) => fn());
    };
  }, [columns.length]);

  return (
    <div
      className="face-wall fade-y relative -mx-4 grid h-full grid-cols-3 gap-4 overflow-y-clip overflow-x-visible px-4 sm:-mx-5 sm:gap-5 sm:px-5 lg:gap-5"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") hoveredRef.current = true;
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") hoveredRef.current = false;
      }}
      onFocusCapture={() => {
        focusedRef.current = true;
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          focusedRef.current = false;
        }
      }}
      aria-label="Galeri pejabat publik yang dapat digulir"
    >
      {columns.map((col, ci) => (
        <div
          key={ci}
          ref={(node) => {
            colWrapRefs.current[ci] = node;
          }}
          className="relative h-full min-w-0 hover:z-20 focus-within:z-20"
        >
          <div
            ref={(node) => {
              trackRefs.current[ci] = node;
            }}
            className="will-change-transform"
          >
            {/* Dua salinan identik dengan pb-4/pb-5 agar loop mulus tanpa jeda */}
            <div
              ref={(node) => {
                copyRefs.current[ci] = node;
              }}
              className="flex flex-col gap-4 pb-4 sm:gap-5 sm:pb-5"
            >
              {col.map((p, i) => (
                <FaceTile key={`${p.id}-a-${i}`} person={p} />
              ))}
            </div>
            <div className="flex flex-col gap-4 pb-4 sm:gap-5 sm:pb-5">
              {col.map((p, i) => (
                <FaceTile key={`${p.id}-b-${i}`} person={p} decorative />
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Versi ponsel: satu baris horizontal auto-scroll + swipe/wheel mandiri & pause saat hover/sentuh. */
export function FaceStrip({ people }: { people: Candidate[] }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const copyRef = useRef<HTMLDivElement | null>(null);

  const loopWidthRef = useRef(0);
  const offsetRef = useRef(0);
  const targetOffsetRef = useRef(0);
  const initializedRef = useRef(false);
  const manualPauseUntilRef = useRef(0);

  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);
  const speedFactorRef = useRef(1);

  useEffect(() => {
    const measure = () => {
      const copyEl = copyRef.current;
      if (!copyEl) return;
      const w = copyEl.offsetWidth;
      if (w <= 0) return;
      loopWidthRef.current = w;
      if (!initializedRef.current) {
        const start = w * 0.04;
        offsetRef.current = start;
        targetOffsetRef.current = start;
        initializedRef.current = true;
        if (trackRef.current) {
          trackRef.current.style.transform = `translate3d(${-start.toFixed(3)}px, 0, 0)`;
        }
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (copyRef.current) ro.observe(copyRef.current);

    const wrap = wrapRef.current;
    let cleanup: (() => void) | undefined;

    if (wrap) {
      const onWheel = (e: WheelEvent) => {
        const w = loopWidthRef.current;
        if (w <= 0) return;
        const primary = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(primary) < 0.5) return;
        e.preventDefault();
        targetOffsetRef.current += normalizeWheelDelta(primary, e.deltaMode) * 0.9;
        manualPauseUntilRef.current = performance.now() + 900;
      };

      let startX: number | null = null;
      let startY: number | null = null;
      let lastX: number | null = null;
      let lockingHorizontal: boolean | null = null;

      const onTouchStart = (e: TouchEvent) => {
        const t = e.touches[0];
        if (!t) return;
        startX = t.clientX;
        startY = t.clientY;
        lastX = t.clientX;
        lockingHorizontal = null;
      };
      const onTouchMove = (e: TouchEvent) => {
        const t = e.touches[0];
        if (!t || startX === null || startY === null || lastX === null) return;
        if (lockingHorizontal === null) {
          const adx = Math.abs(t.clientX - startX);
          const ady = Math.abs(t.clientY - startY);
          if (adx > 4 || ady > 4) {
            lockingHorizontal = adx > ady;
          }
        }
        if (lockingHorizontal) {
          e.preventDefault();
          const dx = lastX - t.clientX;
          lastX = t.clientX;
          targetOffsetRef.current += dx * 1.15;
          manualPauseUntilRef.current = performance.now() + 60_000;
        }
      };
      const onTouchEnd = () => {
        if (lockingHorizontal) {
          manualPauseUntilRef.current = performance.now() + 900;
        }
        startX = null;
        startY = null;
        lastX = null;
        lockingHorizontal = null;
      };

      wrap.addEventListener("wheel", onWheel, { passive: false });
      wrap.addEventListener("touchstart", onTouchStart, { passive: true });
      wrap.addEventListener("touchmove", onTouchMove, { passive: false });
      wrap.addEventListener("touchend", onTouchEnd, { passive: true });
      wrap.addEventListener("touchcancel", onTouchEnd, { passive: true });

      cleanup = () => {
        wrap.removeEventListener("wheel", onWheel);
        wrap.removeEventListener("touchstart", onTouchStart);
        wrap.removeEventListener("touchmove", onTouchMove);
        wrap.removeEventListener("touchend", onTouchEnd);
        wrap.removeEventListener("touchcancel", onTouchEnd);
      };
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      const isPaused =
        hoveredRef.current || focusedRef.current || now < manualPauseUntilRef.current;
      const targetFactor = isPaused ? 0 : 1;
      const factorBlend = 1 - Math.exp(-dt * (isPaused ? 10 : 4.5));
      speedFactorRef.current += (targetFactor - speedFactorRef.current) * factorBlend;

      const w = loopWidthRef.current;
      const track = trackRef.current;
      if (track && w > 0) {
        if (speedFactorRef.current > 0.001) {
          targetOffsetRef.current += STRIP_SPEED * speedFactorRef.current * dt;
        }
        const followBlend = 1 - Math.exp(-dt * 12);
        offsetRef.current += (targetOffsetRef.current - offsetRef.current) * followBlend;
        const wrapped = wrapOffset(offsetRef.current, w);
        track.style.transform = `translate3d(${-wrapped.toFixed(3)}px, 0, 0)`;

        if (Math.abs(offsetRef.current) > w * 100) {
          const diff = targetOffsetRef.current - offsetRef.current;
          offsetRef.current = wrapped;
          targetOffsetRef.current = wrapped + diff;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      cleanup?.();
    };
  }, [people.length]);

  return (
    <div
      ref={wrapRef}
      className="face-wall fade-x overflow-x-clip overflow-y-visible py-4"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") hoveredRef.current = true;
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") hoveredRef.current = false;
      }}
      onFocusCapture={() => {
        focusedRef.current = true;
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          focusedRef.current = false;
        }
      }}
      aria-label="Galeri pejabat publik yang dapat digeser"
    >
      <div ref={trackRef} className="flex w-max will-change-transform">
        <div ref={copyRef} className="flex w-max shrink-0 gap-4 pr-4">
          {people.map((p, i) => (
            <div key={`${p.id}-a-${i}`} className="w-[138px] shrink-0 sm:w-[152px]">
              <FaceTile person={p} lazy />
            </div>
          ))}
        </div>
        <div className="flex w-max shrink-0 gap-4 pr-4">
          {people.map((p, i) => (
            <div key={`${p.id}-b-${i}`} className="w-[138px] shrink-0 sm:w-[152px]">
              <FaceTile person={p} lazy decorative />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

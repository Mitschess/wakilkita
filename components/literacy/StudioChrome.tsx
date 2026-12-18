"use client";

import React from "react";
import Link from "next/link";
import FadeContent from "@/components/FadeContent";
import BlurText from "@/components/BlurText";

export function StudioShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen bg-cream text-ink">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{
          background:
            "radial-gradient(ellipse 60% 100% at 85% 0%, rgba(91,63,228,0.08), transparent 70%)",
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

export function StudioCrumb({
  items,
}: {
  items: { label: string; href?: string }[];
}) {
  return (
    <nav className="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted">
      {items.map((item, i) => (
        <React.Fragment key={`${item.label}-${i}`}>
          {i > 0 && <span className="opacity-40">/</span>}
          {item.href ? (
            <Link href={item.href} className="hover:text-ink transition-colors">
              {item.label}
            </Link>
          ) : (
            <span className="font-semibold text-ink">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

export function StudioHero({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <FadeContent duration={550} className="space-y-4 max-w-3xl">
      <p className="eyebrow text-sage">{eyebrow}</p>
      <BlurText
        text={title}
        delay={35}
        className="font-display text-[38px] sm:text-5xl lg:text-[54px] font-medium tracking-tight text-ink leading-[1.03]"
      />
      <p className="text-[15px] sm:text-base text-ink-soft leading-relaxed max-w-2xl">
        {description}
      </p>
    </FadeContent>
  );
}

export function StudioCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[1.25rem] border border-line bg-white shadow-[0_1px_2px_rgba(18,19,23,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

export function StudioRail({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`border-l-2 border-sage/70 pl-4 sm:pl-5 ${className}`}
    >
      {children}
    </div>
  );
}

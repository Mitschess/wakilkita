import React from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Search, X } from "lucide-react";

// ============================================================
// Kit tampilan bersama POLITRACK ("Tinta v2").
// Komponen di sini tanpa hook sehingga bisa dipakai di server
// maupun client component.
// ============================================================

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export function Container({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cx("mx-auto w-full max-w-6xl px-4 sm:px-6", className)}>{children}</div>;
}

export interface Crumb {
  label: string;
  href?: string;
}

export function Crumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[12.5px] text-ink-muted">
      {items.map((item, i) => (
        <React.Fragment key={`${item.label}-${i}`}>
          {i > 0 && <ChevronRight className="h-3.5 w-3.5 opacity-50" aria-hidden />}
          {item.href ? (
            <Link href={item.href} className="rounded transition-colors hover:text-ink">
              {item.label}
            </Link>
          ) : (
            <span className="max-w-[40ch] truncate font-medium text-ink">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

/** Kepala halaman: pita putih yang menyambung ke belakang navbar. */
export function PageHeader({
  crumbs,
  eyebrow,
  title,
  description,
  aside,
  children,
  className,
}: {
  crumbs?: Crumb[];
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  aside?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cx("relative -mt-[68px] overflow-hidden border-b border-line bg-white pt-[68px]", className)}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-grid opacity-70 [mask-image:radial-gradient(ellipse_60%_90%_at_100%_0%,black,transparent_70%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sage/10 blur-3xl"
      />
      <Container className="relative pb-8 pt-8 sm:pt-10">
        {crumbs && <Crumbs items={crumbs} />}
        <div className="mt-7 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl space-y-4">
            {eyebrow && <p className="eyebrow text-sage">{eyebrow}</p>}
            <h1 className="font-display text-[38px] font-medium leading-[1.03] tracking-tight text-ink sm:text-[52px]">
              {title}
            </h1>
            {description && (
              <div className="max-w-2xl text-[15.5px] leading-relaxed text-ink-soft sm:text-[16.5px]">{description}</div>
            )}
          </div>
          {aside && <div className="shrink-0">{aside}</div>}
        </div>
        {children && <div className="mt-8">{children}</div>}
      </Container>
    </header>
  );
}

export function StatRow({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-4">
      {items.map((item) => (
        <div key={item.label} className="min-w-[88px]">
          <dt className="eyebrow text-ink-muted">{item.label}</dt>
          <dd className="mt-1.5 font-display text-[32px] font-medium leading-none tracking-tight text-ink tabular-nums">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  className,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="max-w-2xl space-y-2.5">
        {eyebrow && <p className="eyebrow text-sage">{eyebrow}</p>}
        <h2 className="font-display text-[30px] font-medium leading-[1.08] tracking-tight text-ink sm:text-[38px]">
          {title}
        </h2>
        {description && <p className="text-[15px] leading-relaxed text-ink-soft">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Card({
  className,
  children,
  as: Tag = "div",
}: {
  className?: string;
  children: React.ReactNode;
  as?: "div" | "section" | "article" | "aside" | "li";
}) {
  return <Tag className={cx("rounded-[22px] border border-line bg-white", className)}>{children}</Tag>;
}

export function CardTitle({ eyebrow, children, action }: { eyebrow?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-1">
        {eyebrow && <p className="eyebrow text-ink-muted">{eyebrow}</p>}
        <h2 className="font-display text-[22px] font-medium leading-tight tracking-tight text-ink">{children}</h2>
      </div>
      {action}
    </div>
  );
}

export function ArrowLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cx(
        "group inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink",
        className,
      )}
    >
      {children}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export const buttonClass = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-full bg-brand-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream transition-colors hover:bg-sage disabled:cursor-not-allowed disabled:bg-line-strong",
  accent:
    "inline-flex items-center justify-center gap-2 rounded-full bg-sage px-5 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-50",
  outline:
    "inline-flex items-center justify-center gap-2 rounded-full border border-line bg-white px-5 py-2.5 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-50",
  ghost:
    "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-semibold text-ink-soft transition-colors hover:bg-surface-sunken hover:text-ink",
} as const;

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

/** Tab terkontrol. `pill` untuk filter, `underline` untuk navigasi isi halaman. */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  variant = "pill",
  className,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  variant?: "pill" | "underline";
  className?: string;
}) {
  if (variant === "underline") {
    return (
      <div role="tablist" className={cx("no-scrollbar -mx-4 flex gap-6 overflow-x-auto px-4 sm:mx-0 sm:px-0", className)}>
        {items.map((item) => {
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={cx(
                "relative shrink-0 whitespace-nowrap pb-3.5 pt-1 text-[14px] font-medium transition-colors",
                active ? "text-ink" : "text-ink-muted hover:text-ink",
              )}
            >
              {item.label}
              {typeof item.count === "number" && (
                <span className={cx("ml-1.5 font-mono text-[11px]", active ? "text-sage" : "text-ink-muted")}>
                  {item.count}
                </span>
              )}
              <span
                className={cx(
                  "absolute inset-x-0 -bottom-px h-[2px] rounded-full transition-colors",
                  active ? "bg-ink" : "bg-transparent",
                )}
              />
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={cx("no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0", className)}>
      <div role="tablist" className="inline-flex gap-1 rounded-full border border-line bg-white p-1">
        {items.map((item) => {
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={cx(
                "shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-[13.5px] font-medium transition-colors",
                active ? "bg-brand-800 text-cream" : "text-ink-soft hover:bg-surface-sunken hover:text-ink",
              )}
            >
              {item.label}
              {typeof item.count === "number" && (
                <span className={cx("ml-1.5 font-mono text-[11px]", active ? "text-brand-300" : "text-ink-muted")}>
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  className,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className={cx("relative", className)}>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-muted" aria-hidden />
      <input
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-12 w-full rounded-full border border-line bg-white pl-11 pr-11 text-[14.5px] text-ink placeholder:text-ink-muted transition focus:border-sage focus:outline-none focus:ring-4 focus:ring-sage/15 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Hapus pencarian"
          className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:bg-surface-sunken hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function Chip({
  children,
  active,
  onClick,
  className,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const cls = cx(
    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors",
    active ? "border-brand-800 bg-brand-800 text-cream" : "border-line bg-white text-ink-soft hover:border-line-strong hover:text-ink",
    className,
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cls} aria-pressed={active}>
      {children}
    </button>
  ) : (
    <span className={cls}>{children}</span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[22px] border border-dashed border-line-strong bg-white/60 px-6 py-14 text-center">
      {icon && (
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-sunken text-ink-muted">{icon}</span>
      )}
      <h3 className="text-[16px] font-semibold text-ink">{title}</h3>
      {description && <p className="max-w-md text-[13.5px] leading-relaxed text-ink-muted">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  const pages: (number | "…")[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== "…") pages.push("…");
  }
  return (
    <nav aria-label="Halaman" className="flex items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, page - 1))}
        disabled={page === 1}
        aria-label="Halaman sebelumnya"
        className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink disabled:opacity-40"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      {pages.map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} className="px-1 text-ink-muted">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            aria-current={p === page ? "page" : undefined}
            className={cx(
              "flex h-10 min-w-10 items-center justify-center rounded-full px-3 font-mono text-[13px] transition-colors",
              p === page ? "bg-brand-800 text-cream" : "text-ink-soft hover:bg-white hover:text-ink",
            )}
          >
            {p}
          </button>
        ),
      )}
      <button
        type="button"
        onClick={() => onChange(Math.min(totalPages, page + 1))}
        disabled={page === totalPages}
        aria-label="Halaman berikutnya"
        className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink disabled:opacity-40"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}

/** Logo partai dengan cadangan singkatan berwarna. */
export function PartyMark({
  logoUrl,
  shortName,
  color,
  size = 40,
  className,
}: {
  logoUrl?: string;
  shortName: string;
  color: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cx("relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white", className)}
      style={{ width: size, height: size }}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={`Logo ${shortName}`} className="h-full w-full object-contain p-1" />
      ) : (
        <span className="text-[11px] font-bold leading-none" style={{ color }}>
          {shortName.slice(0, 6)}
        </span>
      )}
    </span>
  );
}

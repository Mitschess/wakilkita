"use client";

import React from "react";
import { AlertTriangle, X } from "lucide-react";
import { buttonClass, cx } from "@/components/ui/kit";

export const inputClass =
  "h-10 w-full rounded-xl border border-line bg-cream px-3 text-sm text-ink placeholder:text-ink-muted focus:border-sage focus:bg-white focus:outline-none";

export const textareaClass =
  "w-full rounded-xl border border-line bg-cream p-3 text-sm text-ink placeholder:text-ink-muted focus:border-sage focus:bg-white focus:outline-none";

export function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-center gap-1 text-xs font-semibold text-ink">
        {label}
        {required && <span className="text-rejected">*</span>}
      </span>
      {children}
      {hint && <span className="block text-[11px] text-ink-muted">{hint}</span>}
    </label>
  );
}

export function AdminModal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[22px] border border-line bg-white p-6 shadow-lift space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
          <h3 className="font-display text-xl font-medium text-ink">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-surface-sunken hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Hapus",
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-brand-900/55 p-4 backdrop-blur-xs"
      role="alertdialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-[22px] border border-line bg-white p-6 shadow-lift space-y-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rejected/15 text-rejected">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-ink">{title}</h3>
            <p className="text-xs leading-relaxed text-ink-soft">{description}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onCancel} disabled={busy} className={buttonClass.outline}>
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={cx(
              "inline-flex items-center justify-center gap-2 rounded-full bg-rejected px-5 py-2.5 text-[13.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50",
            )}
          >
            {busy ? "Memproses..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function StatusBadge({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "bad" | "muted" | "accent";
  children: React.ReactNode;
}) {
  const styles = {
    ok: "border-verified/30 bg-verified/10 text-verified",
    warn: "border-partial/40 bg-partial/10 text-ink",
    bad: "border-rejected/30 bg-rejected/10 text-rejected",
    muted: "border-line bg-cream text-ink-muted",
    accent: "border-sage/30 bg-gold-50 text-sage",
  } as const;
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        styles[tone],
      )}
    >
      {children}
    </span>
  );
}

export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json?.error?.message || `Request gagal (HTTP ${res.status})`);
  }
  return json as T;
}

import React from "react";
import { PromiseStatus } from "@/lib/types";

interface Props {
  status: PromiseStatus;
  size?: "sm" | "md";
}

export const promiseStatusConfig: Record<
  PromiseStatus,
  { label: string; bg: string; border: string; dot: string }
> = {
  realized: {
    label: "Terealisasi",
    bg: "bg-realized/10 text-realized",
    border: "border-realized/25",
    dot: "bg-realized",
  },
  partially_realized: {
    label: "Sebagian terealisasi",
    bg: "bg-gold-50 text-sage",
    border: "border-gold-200",
    dot: "bg-sage",
  },
  in_progress: {
    label: "Sedang berjalan",
    bg: "bg-in-progress/10 text-in-progress",
    border: "border-in-progress/25",
    dot: "bg-in-progress animate-pulse",
  },
  not_started: {
    label: "Belum dimulai",
    bg: "bg-surface-sunken text-ink-soft",
    border: "border-line",
    dot: "bg-ink-muted",
  },
  not_realized: {
    label: "Tidak terealisasi",
    bg: "bg-not-realized/10 text-not-realized",
    border: "border-not-realized/25",
    dot: "bg-not-realized",
  },
  unverifiable: {
    label: "Belum dapat diverifikasi",
    bg: "bg-cream text-ink-muted",
    border: "border-line",
    dot: "bg-ink-muted",
  },
};

export const StatusPill: React.FC<Props> = ({ status, size = "md" }) => {
  const config = promiseStatusConfig[status] || promiseStatusConfig.not_started;
  const sizeClasses =
    size === "sm"
      ? "px-2 py-0.5 text-[11px] font-medium gap-1.5"
      : "px-2.5 py-1 text-[11.5px] font-semibold gap-2";

  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border ${config.bg} ${config.border} ${sizeClasses}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${config.dot}`} />
      <span>{config.label}</span>
    </span>
  );
};

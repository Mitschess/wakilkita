import React from "react";
import { VerificationStatus } from "@/lib/types";

interface Props {
  status: VerificationStatus;
  showLabel?: boolean;
  size?: "sm" | "md" | "lg";
}

export const verificationConfig: Record<
  VerificationStatus,
  {
    label: string;
    bg: string;
    text: string;
    border: string;
    icon: string;
    description: string;
  }
> = {
  verified: {
    label: "Terverifikasi",
    bg: "bg-verified/10 text-verified",
    text: "text-verified",
    border: "border-verified/25",
    icon: "✓",
    description:
      "Klaim ini telah diverifikasi dengan dokumen resmi atau sumber primer yang dapat ditelusuri.",
  },
  partially_verified: {
    label: "Sebagian terverifikasi",
    bg: "bg-partial/10 text-[#8A6414]",
    text: "text-[#8A6414]",
    border: "border-partial/30",
    icon: "◐",
    description:
      "Sebagian klaim terverifikasi, namun ada rincian atau metrik yang memerlukan pendalaman lebih lanjut.",
  },
  needs_review: {
    label: "Perlu pemeriksaan",
    bg: "bg-needs-review/10 text-[#9A5413]",
    text: "text-[#9A5413]",
    border: "border-needs-review/30",
    icon: "!",
    description:
      "Klaim ini sedang dalam proses pemeriksaan oleh verifikator independen.",
  },
  unverified: {
    label: "Belum terverifikasi",
    bg: "bg-surface-sunken text-ink-soft",
    text: "text-ink-soft",
    border: "border-line",
    icon: "?",
    description:
      "Belum ditemukan dokumen publik atau sumber independen yang memverifikasi klaim ini.",
  },
  rejected: {
    label: "Ditolak",
    bg: "bg-rejected/10 text-rejected",
    text: "text-rejected",
    border: "border-rejected/25",
    icon: "✕",
    description:
      "Klaim ini telah diperiksa dan terbukti tidak akurat atau bertentangan dengan fakta resmi.",
  },
};

export const VerificationBadge: React.FC<Props> = ({
  status,
  showLabel = true,
  size = "md",
}) => {
  const config = verificationConfig[status] || verificationConfig.unverified;

  const sizeClasses = {
    sm: "px-2 py-0.5 text-[11px] font-medium gap-1",
    md: "px-2.5 py-1 text-[11.5px] font-semibold gap-1.5",
    lg: "px-3 py-1.5 text-[13px] font-semibold gap-2",
  };

  return (
    <span
      title={config.description}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border ${config.bg} ${config.border} ${sizeClasses[size]}`}
    >
      <span className="font-bold">{config.icon}</span>
      {showLabel && <span>{config.label}</span>}
    </span>
  );
};

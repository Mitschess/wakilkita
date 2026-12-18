import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Panduan pemilu — Politrack",
  description: "Panduan pemilih: cek DPT, kenali dapil, simulasi TPS, tips anti-hoaks, dan FAQ pemilih merantau.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

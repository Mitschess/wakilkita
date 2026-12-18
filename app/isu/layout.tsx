import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Isu strategis — Politrack",
  description: "Ringkasan isu strategis, konteks regulasi, dan sikap tokoh politik terhadap tiap isu.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

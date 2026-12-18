import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Asisten Politrack",
  description: "Tanya soal pejabat, partai, dan pemilu — dijawab dari data internal dan Wikipedia.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

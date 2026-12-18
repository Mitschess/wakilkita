import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Kuis isu — WakilKita",
  description: "Petakan kedekatan gagasanmu dengan paslon Pilpres 2024 lewat pertanyaan isu strategis.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

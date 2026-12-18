import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Bandingkan pejabat — Politrack",
  description: "Bandingkan jabatan, partai, latar belakang, klaim, janji, dan kinerja hingga empat tokoh secara berdampingan.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Literasi politik — WakilKita",
  description: "Artikel singkat dan glosarium istilah pemilu, lembaga negara, dan tata kelola pemerintahan.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Direktori pejabat — Politrack",
  description: "Cari 1.132 profil gubernur, bupati, wali kota, dan anggota DPR RI berdasarkan nama, partai, dan wilayah.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

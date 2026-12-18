import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin Dashboard — WakilKita",
  description: "Panel admin & kurasi data WakilKita: kelola tokoh, partai, rekam jejak, janji politik, sumber berita, dan audit log.",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}

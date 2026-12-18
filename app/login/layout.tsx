import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Masuk Staf & Admin — WakilKita",
  description: "Masuk ke akun verifier atau administrator WakilKita untuk mengelola data dan sumber publik.",
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}

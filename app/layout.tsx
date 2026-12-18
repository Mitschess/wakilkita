import type { Metadata } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Providers } from "./providers";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
  axes: ["opsz"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "WakilKita — Platform Literasi & Agregasi Rekam Jejak Politik",
  description:
    "Platform literasi politik digital yang mengagregasikan, memverifikasi, dan menyajikan rekam jejak kandidat, janji politik, serta informasi pemilu secara transparan dan netral.",
  keywords: [
    "literasi politik",
    "rekam jejak kandidat",
    "pemilu indonesia",
    "wakilkita",
    "verifikasi fakta",
    "janji politik",
  ],
  icons: {
    icon: "/logo-wakilkita.png",
    shortcut: "/logo-wakilkita.png",
    apple: "/logo-wakilkita.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${geist.variable} ${fraunces.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-cream text-ink font-sans">
        <Providers>
          <Navbar />
          <main className="flex-1 w-full">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}

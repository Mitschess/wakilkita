"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, KeyRound, LogOut, ShieldCheck, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Card, Container, PageHeader, buttonClass, cx } from "@/components/ui/kit";

interface AuthMe {
  configured: boolean;
  authenticated: boolean;
  user: { id: string; email: string | null; displayName: string | null } | null;
  roles: string[];
  isAdmin: boolean;
  isStaff: boolean;
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [me, setMe] = useState<AuthMe | null>(null);

  const loadMe = async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const json = await res.json();
      if (json.ok) setMe(json.data);
    } catch {
      /* abaikan */
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      void loadMe();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!isSupabaseConfigured()) {
      setError("Supabase belum dikonfigurasi di .env.local.");
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      if (mode === "signin") {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        await loadMe();
        router.push("/admin");
        router.refresh();
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() || email.split("@")[0] },
          },
        });
        if (signUpErr) throw signUpErr;
        if (data.session) {
          await loadMe();
          setInfo("Akun berhasil dibuat dan masuk.");
        } else {
          setInfo("Pendaftaran berhasil! Cek email untuk konfirmasi jika diaktifkan di Supabase Auth, lalu masuk.");
          setMode("signin");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses autentikasi.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setMe(null);
      await loadMe();
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pb-20">
      <PageHeader
        crumbs={[{ label: "Beranda", href: "/" }, { label: "Masuk Staf" }]}
        eyebrow="Autentikasi & Akses"
        title={
          <>
            Masuk ke <em className="text-sage">Panel Staf</em>
          </>
        }
        description="Gunakan akun Supabase Anda untuk mengakses Dashboard Admin, pengelolaan data tokoh, sumber berita, dan verifikasi."
      />

      <Container className="py-12">
        <div className="mx-auto max-w-lg space-y-6">
          {me?.authenticated && me.user ? (
            <Card className="p-6 sm:p-8 space-y-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-verified/15 text-verified">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">
                    Sudah masuk sebagai {me.user.displayName || me.user.email}
                  </p>
                  <p className="text-xs text-ink-muted truncate">{me.user.email}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(me.roles.length > 0 ? me.roles : ["user"]).map((r) => (
                      <span
                        key={r}
                        className="rounded-full border border-line bg-cream px-2.5 py-0.5 font-mono text-[11px] font-medium text-ink-soft"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {!me.isStaff && (
                <div className="rounded-2xl border border-partial/40 bg-partial/10 p-4 text-xs text-ink-soft space-y-2">
                  <p className="font-semibold text-ink">Akun ini belum berstatus Verifier/Admin</p>
                  <p>
                    Jalankan perintah berikut di <strong>Supabase SQL Editor</strong> untuk menjadikan akun ini Admin:
                  </p>
                  <pre className="overflow-x-auto rounded-xl border border-line bg-white p-2.5 font-mono text-[11px] text-ink">
                    {`insert into public.user_roles (user_id, role)\nvalues ('${me.user.id}', 'admin')\non conflict do nothing;`}
                  </pre>
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <Link href="/admin" className={buttonClass.primary}>
                  Buka Admin Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={busy}
                  className={buttonClass.outline}
                >
                  <LogOut className="h-4 w-4" />
                  Keluar
                </button>
              </div>
            </Card>
          ) : (
            <Card className="p-6 sm:p-8 space-y-6">
              <div className="flex gap-2 rounded-full border border-line bg-cream p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setError(null);
                    setInfo(null);
                  }}
                  className={cx(
                    "flex-1 inline-flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition-colors",
                    mode === "signin" ? "bg-brand-800 text-cream" : "text-ink-soft hover:text-ink",
                  )}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                    setInfo(null);
                  }}
                  className={cx(
                    "flex-1 inline-flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition-colors",
                    mode === "signup" ? "bg-brand-800 text-cream" : "text-ink-soft hover:text-ink",
                  )}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Daftar Akun
                </button>
              </div>

              {error && (
                <div className="rounded-2xl border border-rejected/40 bg-rejected/10 px-4 py-3 text-xs text-rejected">
                  {error}
                </div>
              )}
              {info && (
                <div className="rounded-2xl border border-verified/40 bg-verified/10 px-4 py-3 text-xs text-ink">
                  {info}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "signup" && (
                  <div className="space-y-1.5">
                    <label htmlFor="fullName" className="block text-xs font-semibold text-ink">
                      Nama Lengkap
                    </label>
                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nama editor / verifier"
                      className="h-11 w-full rounded-xl border border-line bg-cream px-3.5 text-sm text-ink focus:border-sage focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="email" className="block text-xs font-semibold text-ink">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="h-11 w-full rounded-xl border border-line bg-cream px-3.5 text-sm text-ink focus:border-sage focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="password" className="block text-xs font-semibold text-ink">
                    Kata Sandi
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="h-11 w-full rounded-xl border border-line bg-cream px-3.5 text-sm text-ink focus:border-sage focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className={cx(buttonClass.primary, "w-full h-11")}
                >
                  <ShieldCheck className="h-4 w-4" />
                  {busy
                    ? "Memproses..."
                    : mode === "signin"
                      ? "Masuk ke Panel"
                      : "Buat Akun Baru"}
                </button>
              </form>
            </Card>
          )}
        </div>
      </Container>
    </div>
  );
}

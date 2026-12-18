"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LogOut, ShieldAlert, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Card, Container, PageHeader, Tabs, buttonClass } from "@/components/ui/kit";
import { AuditLogPanel, NewsSourcesPanel, OverviewPanel, UsersPanel } from "./AdminOpsPanels";
import { IssuesLiteracyPanel, PartiesPanel, PersonsPanel, RecordsPanel } from "./AdminRecordsPanels";
import {
  CandidaciesPanel,
  ElectionsPanel,
  IssueStancesPanel,
  PositionsAppointmentsPanel,
} from "./AdminExtendedPanels";
import { PipelinePanel, ProposalsReviewPanel } from "./AdminPipelinePanels";

type AdminTab =
  | "overview"
  | "reviews"
  | "pipeline"
  | "persons"
  | "parties"
  | "elections"
  | "candidacies"
  | "positions"
  | "records"
  | "stances"
  | "issues"
  | "sources"
  | "users"
  | "audit";

interface AuthMe {
  configured: boolean;
  authenticated: boolean;
  user: { id: string; email: string | null; displayName: string | null } | null;
  roles: string[];
  isAdmin: boolean;
  isStaff: boolean;
}

export function AdminDashboard() {
  const [tab, setTab] = useState<AdminTab>("overview");
  const [me, setMe] = useState<AuthMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const loadAuth = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const json = await res.json();
      if (json.ok) setMe(json.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAuth();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAuth]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    await loadAuth();
  };

  return (
    <div className="pb-20">
      {notice && (
        <div
          role="status"
          className="fixed top-20 right-4 z-[70] rounded-2xl border border-line bg-brand-900 px-4 py-3 text-xs font-semibold text-cream shadow-lift animate-fade-in"
        >
          {notice}
        </div>
      )}

      <PageHeader
        crumbs={[{ label: "Beranda", href: "/" }, { label: "Admin Dashboard" }]}
        eyebrow="Fase 5 · Manajemen Data"
        title={
          <>
            Panel <em className="text-sage">Admin & Kurasi</em>
          </>
        }
        description="Kelola tokoh, partai, rekam jejak, janji politik, isu, sumber berita, role pengguna, dan audit log perubahan secara transparan."
        aside={
          me?.authenticated && me.user ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-right text-xs">
                <p className="font-semibold text-ink">{me.user.displayName || me.user.email}</p>
                <p className="font-mono text-[11px] text-sage">{me.roles.join(", ") || "user"}</p>
              </div>
              <button type="button" onClick={handleSignOut} className={buttonClass.outline}>
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          ) : undefined
        }
      />

      <Container className="py-10 space-y-8">
        {loading ? (
          <div className="h-48 animate-pulse rounded-[22px] border border-line bg-white" />
        ) : !me?.authenticated ? (
          <Card className="mx-auto max-w-xl p-8 text-center space-y-4">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-50 text-sage">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <h2 className="font-display text-2xl text-ink">Masuk untuk Mengakses Dashboard</h2>
            <p className="text-sm text-ink-soft">
              Seluruh operasi perubahan data dilindungi oleh Supabase Auth dan RLS berbasis role (<code className="font-mono">verifier</code> / <code className="font-mono">admin</code>).
            </p>
            <div className="pt-2">
              <Link href="/login" className={buttonClass.primary}>
                Masuk / Daftar Staf
              </Link>
            </div>
          </Card>
        ) : !me.isStaff ? (
          <Card className="mx-auto max-w-2xl p-8 space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-partial/15 text-partial">
                <ShieldAlert className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <h2 className="font-display text-2xl text-ink">Akses Terbatas</h2>
                <p className="text-sm text-ink-soft">
                  Anda login sebagai <strong className="text-ink">{me.user?.email}</strong> dengan role{" "}
                  <code className="font-mono">{me.roles.join(", ") || "user"}</code>. Dashboard ini hanya untuk <code className="font-mono">verifier</code> atau <code className="font-mono">admin</code>.
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-cream p-4 space-y-2 text-xs">
              <p className="font-semibold text-ink">Cara mempromosikan akun ini menjadi Admin di Supabase SQL Editor:</p>
              <pre className="overflow-x-auto rounded-xl border border-line bg-white p-3 font-mono text-[11px] text-ink">
                {`insert into public.user_roles (user_id, role)\nvalues ('${me.user?.id}', 'admin')\non conflict do nothing;`}
              </pre>
            </div>
          </Card>
        ) : (
          <>
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { id: "overview", label: "Ringkasan" },
                { id: "reviews", label: "Verifikasi" },
                { id: "pipeline", label: "Pipeline Berita" },
                { id: "persons", label: "Tokoh" },
                { id: "parties", label: "Partai" },
                { id: "elections", label: "Pemilu" },
                { id: "candidacies", label: "Pencalonan" },
                { id: "positions", label: "Jabatan" },
                { id: "records", label: "Rekam Jejak & Janji" },
                { id: "stances", label: "Posisi Isu" },
                { id: "issues", label: "Isu & Literasi" },
                ...(me.isAdmin
                  ? ([
                      { id: "sources", label: "Sumber Berita" },
                      { id: "users", label: "Pengguna" },
                      { id: "audit", label: "Audit Log" },
                    ] as const)
                  : []),
              ]}
            />

            {tab === "overview" && <OverviewPanel onJumpTab={setTab} />}
            {tab === "reviews" && <ProposalsReviewPanel onNotify={notify} />}
            {tab === "pipeline" && <PipelinePanel onNotify={notify} />}
            {tab === "persons" && <PersonsPanel onNotify={notify} />}
            {tab === "parties" && <PartiesPanel onNotify={notify} />}
            {tab === "elections" && <ElectionsPanel onNotify={notify} />}
            {tab === "candidacies" && <CandidaciesPanel onNotify={notify} />}
            {tab === "positions" && <PositionsAppointmentsPanel onNotify={notify} />}
            {tab === "records" && <RecordsPanel onNotify={notify} />}
            {tab === "stances" && <IssueStancesPanel onNotify={notify} />}
            {tab === "issues" && <IssuesLiteracyPanel onNotify={notify} />}
            {me.isAdmin && tab === "sources" && <NewsSourcesPanel onNotify={notify} />}
            {me.isAdmin && tab === "users" && (
              <UsersPanel
                currentUserId={me.user?.id ?? ""}
                isAdmin={me.isAdmin}
                onNotify={notify}
              />
            )}
            {me.isAdmin && tab === "audit" && <AuditLogPanel />}
          </>
        )}
      </Container>
    </div>
  );
}

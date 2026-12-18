"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUp,
  ArrowUpRight,
  Database,
  Globe,
  Landmark,
  BookOpen,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import type { AssistantCard, AssistantReply } from "@/lib/assistant/engine";
import { createInitialAvatar } from "@/lib/avatar";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  reply?: AssistantReply;
  error?: boolean;
}

const TOPICS = [
  {
    icon: Landmark,
    title: "Kepala daerah",
    questions: ["Siapa gubernur Jawa Timur?", "Siapa bupati Banyuwangi?", "Siapa wali kota Bandung?"],
  },
  {
    icon: Users,
    title: "Anggota DPR RI",
    questions: ["Siapa anggota DPR dapil Jawa Timur IV?", "Siapa anggota DPR dapil DKI Jakarta II?"],
  },
  {
    icon: Sparkles,
    title: "Kandidat & janji",
    questions: ["Apa janji politik Prabowo Subianto?", "Bagaimana rekam jejak Anies Baswedan?"],
  },
  {
    icon: BookOpen,
    title: "Istilah pemilu",
    questions: ["Apa itu ambang batas parlemen?", "Apa itu dapil?"],
  },
];

const STARTERS = [
  { label: "Kepala daerah", q: "Siapa gubernur Jawa Timur?" },
  { label: "Wakil rakyat", q: "Siapa anggota DPR dapil Jawa Timur IV?" },
  { label: "Janji politik", q: "Apa janji politik Prabowo Subianto?" },
  { label: "Glosarium", q: "Apa itu ambang batas parlemen?" },
];

const MODE_LABEL: Record<AssistantReply["mode"], { label: string; icon: typeof Database }> = {
  local: { label: "Data internal", icon: Database },
  web: { label: "Wikipedia", icon: Globe },
  mixed: { label: "Data internal + Wikipedia", icon: Database },
  guard: { label: "Prinsip netralitas", icon: ShieldCheck },
};

// ---------------------------------------------------------------- rich text

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}

function RichText({ text }: { text: string }) {
  const nodes: React.ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (!bullets.length) return;
    const items = bullets;
    nodes.push(
      <ul key={`ul-${nodes.length}`} className="space-y-1.5">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-sage/70" />
            <span>{inline(item)}</span>
          </li>
        ))}
      </ul>,
    );
    bullets = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-•]\s+(.*)$/);
    if (bullet) {
      bullets.push(bullet[1]);
      continue;
    }
    flush();
    if (line.trim()) nodes.push(<p key={`p-${nodes.length}`}>{inline(line)}</p>);
  }
  flush();
  return <div className="space-y-2.5">{nodes}</div>;
}

// ---------------------------------------------------------------- parts

function ResultCard({ card }: { card: AssistantCard }) {
  const round = card.kind === "candidate" ? "rounded-full object-cover object-top" : "rounded-lg object-contain p-1";
  const body = (
    <>
      {card.imageUrl || card.kind === "candidate" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={card.imageUrl || createInitialAvatar(card.title)}
          alt=""
          loading="lazy"
          className={`h-10 w-10 shrink-0 bg-mist ${round}`}
        />
      ) : (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-sunken text-ink-muted">
          {card.kind === "wiki" ? <Globe className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-semibold text-ink">{card.title}</span>
        {card.subtitle && <span className="block truncate text-[12px] text-ink-muted">{card.subtitle}</span>}
      </span>
      <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted transition-colors group-hover:text-sage" />
    </>
  );
  const cls =
    "group flex items-center gap-3 rounded-2xl border border-line bg-white p-2.5 pr-3 transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_12px_24px_-16px_rgba(18,19,23,0.35)]";
  return card.external ? (
    <a href={card.href} target="_blank" rel="noreferrer" className={cls}>
      {body}
    </a>
  ) : (
    <Link href={card.href} className={cls}>
      {body}
    </Link>
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function AssistantMessage({
  msg,
  isLast,
  onAsk,
}: {
  msg: Message;
  isLast: boolean;
  onAsk: (q: string) => void;
}) {
  const reply = msg.reply;
  const mode = reply ? MODE_LABEL[reply.mode] : undefined;
  const sources = reply?.sources ?? [];
  const [showSources, setShowSources] = useState(false);

  return (
    <div className="flex gap-3 animate-fade-in-up">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-800 text-signal">
        <Sparkles className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold text-ink">Asisten WakilKita</span>
          {mode && (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-sunken px-2 py-0.5 text-[11px] font-medium text-ink-muted">
              <mode.icon className="h-3 w-3" /> {mode.label}
            </span>
          )}
        </div>

        <div
          className={`text-[14.5px] leading-relaxed ${msg.error ? "text-rejected" : "text-ink-soft"}`}
        >
          <RichText text={msg.content} />
        </div>

        {reply && reply.cards.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {reply.cards.slice(0, 8).map((card) => (
              <ResultCard key={`${card.href}-${card.title}`} card={card} />
            ))}
          </div>
        )}

        {sources.length > 0 && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowSources((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-muted hover:text-ink"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-sage" />
              {sources.length} sumber {showSources ? "· sembunyikan" : "· tampilkan"}
            </button>
            {showSources && (
              <ul className="flex flex-wrap gap-1.5">
                {sources.slice(0, 10).map((s) => (
                  <li key={s.id}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                      title={s.name}
                      className="inline-flex max-w-[260px] items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[11.5px] text-ink-soft hover:border-sage hover:text-sage"
                    >
                      <span className="truncate">{s.publisher ?? s.name}</span>
                      <span className="shrink-0 font-mono text-[10px] text-ink-muted">{hostOf(s.url)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {isLast && reply && reply.suggestions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {reply.suggestions.slice(0, 4).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onAsk(s)}
                className="rounded-full border border-gold-200 bg-gold-50 px-3 py-1.5 text-[12.5px] font-medium text-sage transition-colors hover:border-sage hover:bg-white"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- page

function AssistantChat() {
  const searchParams = useSearchParams();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const started = useRef(false);

  const send = useCallback(
    async (text: string) => {
      const query = text.trim();
      if (!query || thinking) return;
      const history = messages
        .filter((m) => !m.error)
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", content: query }]);
      setInput("");
      if (inputRef.current) inputRef.current.style.height = "";
      setThinking(true);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: query, history }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Asisten sedang tidak bisa menjawab.");
        const reply = data as AssistantReply;
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: "assistant", content: reply.content, reply },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content: err instanceof Error ? err.message : "Gagal terhubung ke asisten.",
            error: true,
          },
        ]);
      } finally {
        setThinking(false);
      }
    },
    [thinking, messages],
  );

  // Pertanyaan dari tautan (?q=...) langsung dikirim sekali
  useEffect(() => {
    const q = searchParams.get("q");
    if (!q || started.current) return;
    const id = window.setTimeout(() => {
      if (started.current) return;
      started.current = true;
      void send(q);
    }, 0);
    return () => window.clearTimeout(id);
  }, [searchParams, send]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  const reset = () => {
    setMessages([]);
    setInput("");
    inputRef.current?.focus();
  };

  const empty = messages.length === 0 && !thinking;

  return (
    <div className="mx-auto flex w-full max-w-6xl gap-5 px-3 pb-4 pt-4 sm:px-4 lg:h-[calc(100dvh-68px)]">
      {/* SIDEBAR */}
      <aside className="hidden w-[290px] shrink-0 flex-col gap-4 overflow-y-auto pb-2 lg:flex [&>*]:shrink-0">
        <div className="relative overflow-hidden rounded-[24px] bg-ink-glow p-5 text-cream">
          <div className="aurora opacity-60" aria-hidden />
          <div className="relative space-y-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-signal">
              <Sparkles className="h-5 w-5" />
            </span>
            <h1 className="font-display text-2xl font-medium leading-tight tracking-tight">Asisten WakilKita</h1>
            <p className="text-[13px] leading-relaxed text-brand-300">
              Menjawab dari direktori 1.100+ pejabat, data partai, isu, dan glosarium — lalu
              dilengkapi ringkasan Wikipedia secara langsung.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-brand-200">
                <Database className="h-3 w-3" /> Data internal
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-brand-200">
                <Globe className="h-3 w-3" /> Wikipedia
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-signal/15 px-2 py-0.5 text-[11px] font-semibold text-signal">
                Tanpa API berbayar
              </span>
            </div>
          </div>
        </div>

        <div className="card space-y-4 p-4">
          <p className="eyebrow px-1 text-ink-muted">Yang bisa ditanyakan</p>
          {TOPICS.map((topic) => (
            <div key={topic.title} className="space-y-1.5">
              <p className="flex items-center gap-2 px-1 text-[13px] font-semibold text-ink">
                <topic.icon className="h-3.5 w-3.5 text-sage" /> {topic.title}
              </p>
              {topic.questions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  disabled={thinking}
                  className="block w-full rounded-xl px-2.5 py-1.5 text-left text-[12.5px] text-ink-soft transition-colors hover:bg-surface-sunken hover:text-ink disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          ))}
        </div>

        <p className="flex gap-2 px-2 text-[11.5px] leading-relaxed text-ink-muted">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage" />
          Asisten tidak memberi rekomendasi pilihan. Periksa kembali setiap jawaban melalui sumbernya.
        </p>
      </aside>

      {/* CHAT */}
      <section className="flex min-h-[calc(100dvh-90px)] flex-1 flex-col overflow-hidden rounded-[28px] border border-line bg-white lg:min-h-0">
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-800 text-signal">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[14px] font-semibold text-ink">Asisten WakilKita</p>
              <p className="text-[11px] text-ink-muted">Data internal + Wikipedia</p>
            </div>
          </div>
          <p className="hidden text-[13px] text-ink-muted lg:block">
            {messages.length === 0 ? "Percakapan baru" : `${messages.filter((m) => m.role === "user").length} pertanyaan`}
          </p>
          <button
            type="button"
            onClick={reset}
            disabled={messages.length === 0 || thinking}
            aria-label="Percakapan baru"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-3 py-1.5 text-[12.5px] font-medium text-ink-soft transition-colors hover:border-ink hover:text-ink disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Percakapan baru</span>
          </button>
        </header>

        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          {empty ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col justify-center gap-8 px-5 py-12">
              <div className="space-y-3">
                <p className="eyebrow text-sage">Tanya apa saja</p>
                <h2 className="font-display text-[34px] font-medium leading-[1.05] tracking-tight text-ink sm:text-[44px]">
                  Siapa yang mewakilimu? <span className="italic text-sage">Tanyakan di sini.</span>
                </h2>
                <p className="text-[15px] leading-relaxed text-ink-soft">
                  Sebut nama pejabat, provinsi, kabupaten/kota, dapil, partai, atau istilah pemilu.
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {STARTERS.map((s) => (
                  <button
                    key={s.q}
                    type="button"
                    onClick={() => send(s.q)}
                    className="group rounded-2xl border border-line bg-cream/60 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-line-strong hover:bg-white"
                  >
                    <span className="eyebrow text-ink-muted">{s.label}</span>
                    <span className="mt-2 flex items-start justify-between gap-3 text-[14px] font-medium text-ink">
                      {s.q}
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted transition-colors group-hover:text-sage" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-7 px-4 py-6 sm:px-6">
              {messages.map((msg, i) =>
                msg.role === "user" ? (
                  <div key={msg.id} className="flex justify-end animate-fade-in">
                    <div className="max-w-[85%] rounded-3xl rounded-br-lg bg-brand-800 px-4 py-2.5 text-[14.5px] leading-relaxed text-cream">
                      {msg.content}
                    </div>
                  </div>
                ) : (
                  <AssistantMessage
                    key={msg.id}
                    msg={msg}
                    isLast={i === messages.length - 1 && !thinking}
                    onAsk={send}
                  />
                ),
              )}
              {thinking && (
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-800 text-signal">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span className="flex items-center gap-1 rounded-full bg-surface-sunken px-3.5 py-2.5">
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-sage" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-sage" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-sage" />
                  </span>
                  <span className="text-[12.5px] text-ink-muted">Mencari di direktori & Wikipedia…</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-line bg-white p-3 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="mx-auto flex max-w-3xl items-end gap-2 rounded-[22px] border border-line bg-surface-sunken p-1.5 pl-4 transition-colors focus-within:border-sage focus-within:bg-white focus-within:ring-4 focus-within:ring-sage/10"
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={500}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              placeholder="Contoh: siapa bupati Jember?"
              className="max-h-[140px] flex-1 resize-none bg-transparent py-2.5 text-[14.5px] text-ink placeholder:text-ink-muted focus:outline-none"
            />
            <button
              type="submit"
              disabled={thinking || !input.trim()}
              aria-label="Kirim pertanyaan"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-800 text-cream transition-all hover:bg-sage disabled:bg-line-strong disabled:text-white"
            >
              <ArrowUp className="h-[18px] w-[18px]" />
            </button>
          </form>
          <p className="mx-auto mt-2 max-w-3xl px-2 text-center text-[11px] text-ink-muted">
            Enter untuk kirim · Shift + Enter baris baru · Jawaban bisa keliru, cek sumbernya.
          </p>
        </div>
      </section>
    </div>
  );
}

export default function AssistantPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-ink-muted">Memuat asisten…</div>}>
      <AssistantChat />
    </Suspense>
  );
}

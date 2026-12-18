import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, CalendarDays, Clock, PenLine, Sparkles } from "lucide-react";
import { mockArticles } from "@/lib/data/articles";
import { fetchAllArticles, fetchArticleBySlug } from "@/lib/db/repository";
import { Markdown, extractHeadings } from "@/components/literacy/Markdown";
import { Card, Container, Crumbs } from "@/components/ui/kit";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return mockArticles.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = await fetchArticleBySlug(slug);
  return article
    ? { title: `${article.title} — Literasi WakilKita`, description: article.excerpt }
    : { title: "Artikel tidak ditemukan — WakilKita" };
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

export default async function ArticleDetailPage({ params }: Props) {
  const { slug } = await params;
  const [article, { articles }] = await Promise.all([
    fetchArticleBySlug(slug),
    fetchAllArticles(),
  ]);
  if (!article) notFound();

  const headings = extractHeadings(article.content);
  const related = [
    ...articles.filter((a) => a.id !== article.id && a.category === article.category),
    ...articles.filter((a) => a.id !== article.id && a.category !== article.category),
  ].slice(0, 3);

  return (
    <div className="pb-20">
      <header className="relative -mt-[68px] overflow-hidden border-b border-line bg-white pt-[68px]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-grid opacity-70 [mask-image:radial-gradient(ellipse_60%_90%_at_100%_0%,black,transparent_70%)]"
        />
        <div className="relative mx-auto w-full max-w-6xl px-4 pb-10 pt-8 sm:px-6">
          <Crumbs items={[{ label: "Beranda", href: "/" }, { label: "Literasi", href: "/literasi" }, { label: article.title }]} />
          <span className="mt-8 inline-block rounded-full bg-gold-50 px-3 py-1 text-[12.5px] font-semibold text-sage">{article.category}</span>
          <h1 className="mt-4 max-w-4xl font-display text-[38px] font-medium leading-[1.04] tracking-tight text-ink sm:text-[56px]">{article.title}</h1>
          <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-ink-soft">{article.excerpt}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <PenLine className="h-4 w-4" /> {article.author}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" /> {formatDate(article.publishedAt)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" /> {article.readTime} menit baca
            </span>
          </div>
        </div>
      </header>

      <Container className="grid gap-10 py-10 lg:grid-cols-[1fr_240px] lg:items-start">
        <article className="min-w-0">
          <Card className="px-6 py-8 sm:px-10 sm:py-10">
            <Markdown source={article.content} />
            {article.tags.length > 0 && (
              <div className="mt-10 flex flex-wrap gap-2 border-t border-line pt-6">
                {article.tags.map((tag) => (
                  <span key={tag} className="rounded-full border border-line px-3 py-1 text-[12.5px] text-ink-soft">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </Card>
          <Link href="/literasi" className="mt-6 inline-flex items-center gap-2 text-[13.5px] font-semibold text-ink-soft hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Semua artikel
          </Link>
        </article>

        <aside className="space-y-5 lg:sticky lg:top-24">
          {headings.length > 1 && (
            <nav aria-label="Daftar isi" className="rounded-[22px] border border-line bg-white p-5">
              <p className="eyebrow text-ink-muted">Daftar isi</p>
              <ol className="mt-3 space-y-2">
                {headings.map((h, i) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`} className="flex gap-2.5 text-[13.5px] leading-snug text-ink-soft hover:text-sage">
                      <span className="font-mono text-[11px] text-ink-muted">{String(i + 1).padStart(2, "0")}</span>
                      {h.text}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <Link
            href={`/asisten?q=${encodeURIComponent(`Jelaskan ${article.title.toLowerCase()}`)}`}
            className="flex items-start gap-3 rounded-[22px] bg-brand-800 p-5 text-cream transition-colors hover:bg-brand-700"
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
            <span className="text-[13.5px] leading-snug">
              Masih bingung? <strong className="font-semibold">Tanya asisten</strong> soal topik ini.
            </span>
          </Link>
        </aside>
      </Container>

      {related.length > 0 && (
        <Container className="border-t border-line pt-12">
          <h2 className="font-display text-[28px] font-medium tracking-tight text-ink">Bacaan berikutnya</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {related.map((a) => (
              <Link key={a.id} href={`/literasi/${a.slug}`} className="group flex flex-col rounded-[22px] border border-line bg-white p-6 transition-colors hover:border-line-strong">
                <span className="text-[12px] font-semibold text-sage">{a.category}</span>
                <span className="mt-2 font-display text-[20px] font-medium leading-snug text-ink group-hover:text-sage">{a.title}</span>
                <span className="mt-auto flex items-center justify-between pt-5 text-[12.5px] text-ink-muted">
                  {a.readTime} menit baca
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </Link>
            ))}
          </div>
        </Container>
      )}
    </div>
  );
}

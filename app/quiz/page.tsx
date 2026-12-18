import { fetchCandidatesByIdsOrSlugs, fetchQuizQuestions } from "@/lib/db/repository";
import QuizClient, { type QuizPairMeta } from "@/components/quiz/QuizClient";
import type { QuizQuestionItem } from "@/lib/quiz";

export const dynamic = "force-dynamic";

const DEFAULT_PAIRS: Record<string, QuizPairMeta> = {
  "c-001": {
    number: "01",
    names: "Anies Baswedan & Muhaimin Iskandar",
    slug: "anies-baswedan",
    photos: ["/images/anies.jpg", "/images/muhaimin.jpg"],
  },
  "c-003": {
    number: "02",
    names: "Prabowo Subianto & Gibran Rakabuming",
    slug: "prabowo-subianto",
    photos: ["/images/Prabowo.jpg", "/images/gibran.webp"],
  },
  "c-005": {
    number: "03",
    names: "Ganjar Pranowo & Mahfud MD",
    slug: "ganjar-pranowo",
    photos: ["/images/ganjar.jpg", "/images/mahfud.jpg"],
  },
};

export default async function QuizPage() {
  let questions: QuizQuestionItem[] = [];
  let quizError: string | undefined;
  const pairs: Record<string, QuizPairMeta> = { ...DEFAULT_PAIRS };
  let compareQuery = "?c1=anies-baswedan&c2=prabowo-subianto&c3=ganjar-pranowo";

  try {
    const [quizRes, paslonCandidates] = await Promise.all([
      fetchQuizQuestions(),
      fetchCandidatesByIdsOrSlugs(["anies-baswedan", "prabowo-subianto", "ganjar-pranowo"]).catch(() => []),
    ]);
    questions = quizRes.questions;
    if (paslonCandidates.length > 0) {
      const slugToKey: Record<string, string> = {
        "anies-baswedan": "c-001",
        "prabowo-subianto": "c-003",
        "ganjar-pranowo": "c-005",
      };
      const ids: string[] = [];
      for (const c of paslonCandidates) {
        const key = slugToKey[c.slug];
        if (key && pairs[key]) {
          pairs[key] = {
            ...pairs[key],
            slug: c.slug,
            photos: [c.photoUrl || pairs[key].photos[0], pairs[key].photos[1]],
          };
        }
        ids.push(c.id);
      }
      if (ids.length >= 2) {
        compareQuery = `?${ids.map((id, i) => `c${i + 1}=${encodeURIComponent(id)}`).join("&")}`;
      }
    }
  } catch (err) {
    quizError =
      err instanceof Error
        ? err.message
        : "Gagal memuat pertanyaan kuis dari Supabase.";
  }

  return (
    <QuizClient
      questions={questions}
      pairs={pairs}
      compareQuery={compareQuery}
      quizError={quizError}
    />
  );
}

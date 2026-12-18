export interface QuizOption {
  id: string;
  text: string;
  scores: Record<string, number>;
}

export interface QuizQuestionItem {
  id: string;
  slug: string;
  category: string;
  categoryLabel: string;
  categoryIcon: string;
  question: string;
  options: QuizOption[];
}

export interface QuizCategorySummary {
  id: string;
  label: string;
  count: number;
}

export interface QuizResult {
  candidateId: string;
  candidateName: string;
  matchPercentage: number;
  topIssues: string[];
}

export interface GuideItem {
  id: string;
  guideType: "pemilu101_step" | "anti_hoax_tip" | "faq" | "institution";
  sortOrder: number;
  slug: string;
  title: string;
  description: string;
  icon: string;
  tips: string[];
}

const DEFAULT_CANDIDATE_NAMES: Record<string, string> = {
  "c-001": "Anies & Cak Imin (No. 1)",
  "c-003": "Prabowo & Gibran (No. 2)",
  "c-005": "Ganjar & Mahfud (No. 3)",
};

export function calculateQuizResults(
  questions: QuizQuestionItem[],
  answers: Record<string, string>,
  candidateNames: Record<string, string> = DEFAULT_CANDIDATE_NAMES,
): QuizResult[] {
  const candidateScores: Record<string, number> = {};
  const candidateTopics: Record<string, Set<string>> = {};
  const categoryLabels = new Map<string, string>();
  let maxPossible = 0;

  for (const question of questions) {
    categoryLabels.set(question.category, question.categoryLabel);
    const selectedOptionId = answers[question.id] ?? answers[question.slug];
    if (!selectedOptionId) continue;

    const option = question.options.find((o) => o.id === selectedOptionId);
    if (!option) continue;

    maxPossible += 3;

    for (const [candidateId, score] of Object.entries(option.scores)) {
      candidateScores[candidateId] = (candidateScores[candidateId] ?? 0) + score;
      if (!candidateTopics[candidateId]) candidateTopics[candidateId] = new Set();
      if (score >= 2) candidateTopics[candidateId].add(question.category);
    }
  }

  return Object.entries(candidateScores)
    .map(([candidateId, score]) => ({
      candidateId,
      candidateName: candidateNames[candidateId] || candidateId,
      matchPercentage: maxPossible > 0 ? Math.round((score / maxPossible) * 100) : 0,
      topIssues: Array.from(candidateTopics[candidateId] ?? []).map(
        (c) => categoryLabels.get(c) ?? c,
      ),
    }))
    .sort((a, b) => b.matchPercentage - a.matchPercentage);
}

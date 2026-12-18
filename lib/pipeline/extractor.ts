import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface PersonLookup {
  id: string;
  full_name: string;
  slug: string;
  aliases: string[];
}

interface ExtractedProposalDraft {
  person_name: string;
  update_type:
    | "appointment_change"
    | "new_appointment"
    | "new_track_record"
    | "track_record_update"
    | "new_promise_evidence"
    | "new_performance_metric"
    | "other";
  target_table: string;
  operation: "insert" | "update" | "close_appointment";
  confidence: number;
  evidence_excerpt: string;
  proposed_data: Record<string, unknown>;
}

function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.,'"`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchPersonMentions(
  text: string,
  persons: PersonLookup[],
): { person: PersonLookup; mentionedName: string; confidence: number; method: "exact_name" | "alias" | "entity_matching"; context: string }[] {
  const lower = text.toLowerCase();
  const matches: {
    person: PersonLookup;
    mentionedName: string;
    confidence: number;
    method: "exact_name" | "alias" | "entity_matching";
    context: string;
  }[] = [];

  for (const p of persons) {
    const fullLower = p.full_name.toLowerCase();
    let idx = lower.indexOf(fullLower);
    let method: "exact_name" | "alias" | "entity_matching" = "exact_name";
    let matchedText = p.full_name;
    let confidence = 0.96;

    if (idx === -1 && p.aliases.length > 0) {
      for (const alias of p.aliases) {
        if (alias.trim().length < 4) continue;
        const aIdx = lower.indexOf(alias.toLowerCase());
        if (aIdx !== -1) {
          idx = aIdx;
          method = "alias";
          matchedText = alias;
          confidence = 0.88;
          break;
        }
      }
    }

    // Cek 2 kata pertama nama lengkap (mis. "Anies Baswedan", "Prabowo Subianto", "Khofifah Indar")
    if (idx === -1) {
      const parts = normalizeName(p.full_name).split(" ").filter((w) => w.length >= 3);
      if (parts.length >= 2) {
        const twoWords = `${parts[0]} ${parts[1]}`;
        const tIdx = lower.indexOf(twoWords);
        if (tIdx !== -1) {
          idx = tIdx;
          method = "entity_matching";
          matchedText = twoWords;
          confidence = 0.78;
        }
      }
    }

    if (idx !== -1) {
      const start = Math.max(0, idx - 80);
      const end = Math.min(text.length, idx + 180);
      matches.push({
        person: p,
        mentionedName: matchedText,
        confidence,
        method,
        context: text.slice(start, end).trim(),
      });
    }

    if (matches.length >= 5) break;
  }

  return matches;
}

function heuristicExtractProposals(
  article: { title: string; summary: string | null; content: string | null; published_at: string | null },
  mentions: ReturnType<typeof matchPersonMentions>,
): ExtractedProposalDraft[] {
  const fullText = `${article.title}. ${article.summary ?? ""} ${article.content ?? ""}`.trim();
  const lower = fullText.toLowerCase();
  const proposals: ExtractedProposalDraft[] = [];

  for (const m of mentions) {
    let update_type: ExtractedProposalDraft["update_type"] = "new_track_record";
    let target_table = "track_records";
    let operation: ExtractedProposalDraft["operation"] = "insert";
    let category: "achievement" | "policy" | "controversy" | "legal_case" | "career" | "public_statement" =
      "public_statement";
    let confidence = Math.min(0.84, m.confidence * 0.85);

    if (/\b(dilantik|resmi menjabat|menjabat sebagai|ditunjuk sebagai|plt\.|menggantikan|paw)\b/i.test(lower)) {
      update_type = "new_track_record";
      category = "career";
      confidence = Math.min(0.86, m.confidence * 0.9);
    } else if (/\b(mengundurkan diri|diberhentikan|selesai masa jabatan|dicopot)\b/i.test(lower)) {
      update_type = "appointment_change";
      target_table = "appointments";
      operation = "update";
      confidence = 0.76;
    } else if (/\b(uu|ruu|perda|perpres|kebijakan|program|anggaran|apbn|apbd|regulasi)\b/i.test(lower)) {
      category = "policy";
      confidence = 0.8;
    } else if (/\b(kpk|kejaksaan|tersangka|korupsi|sidang|gugatan|mk)\b/i.test(lower)) {
      category = "legal_case";
      confidence = 0.79;
    } else if (/\b(penghargaan|rekor|terbaik|prestasi|apresiasi)\b/i.test(lower)) {
      category = "achievement";
      confidence = 0.78;
    }

    const proposed_data =
      target_table === "appointments"
        ? {
            appointment_status: "completed",
            end_date: article.published_at ? article.published_at.slice(0, 10) : new Date().toISOString().slice(0, 10),
            notes: `Terdeteksi dari berita: ${article.title}`,
          }
        : {
            title: article.title.slice(0, 260),
            description: (article.summary || article.title).slice(0, 1200),
            category,
            entry_kind: "claim",
            factual_status: "confirmed",
            verification_status: "needs_review",
            period_start: article.published_at ? article.published_at.slice(0, 10) : null,
          };

    proposals.push({
      person_name: m.person.full_name,
      update_type,
      target_table,
      operation,
      confidence,
      evidence_excerpt: m.context || article.title,
      proposed_data,
    });
  }

  return proposals;
}

async function tryLlmExtraction(
  article: { title: string; summary: string | null; content: string | null },
  matchedNames: string[],
): Promise<{ model: string; proposals: ExtractedProposalDraft[] } | null> {
  const prompt = `Ekstrak fakta rekam jejak politik atau perubahan jabatan dari berita Indonesia berikut KHUSUS untuk tokoh yang disebut (${matchedNames.join(", ")}).
Judul: ${article.title}
Ringkasan: ${(article.summary ?? article.content ?? "").slice(0, 2000)}

Balas HANYA JSON array (maksimal 3 item) dengan skema:
[{"person_name":"...","update_type":"new_track_record|appointment_change|new_promise_evidence","target_table":"track_records|appointments","operation":"insert|update","confidence":0.0-1.0,"evidence_excerpt":"kutipan singkat","proposed_data":{"title":"...","description":"...","category":"policy|achievement|controversy|legal_case|career|public_statement"}}]`;

  // 1. Gemini API
  if (process.env.GEMINI_API_KEY) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
          }),
          signal: AbortSignal.timeout(12000),
        },
      );
      if (res.ok) {
        const json = await res.json();
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed)) {
          return { model: "gemini-2.0-flash", proposals: parsed as ExtractedProposalDraft[] };
        }
      }
    } catch {
      /* fallback */
    }
  }

  // 2. OpenAI API
  if (process.env.OPENAI_API_KEY) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const json = await res.json();
        const rawText = (json?.choices?.[0]?.message?.content ?? "[]").replace(/```json|```/g, "").trim();
        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed)) {
          return { model: process.env.OPENAI_MODEL || "gpt-4o-mini", proposals: parsed as ExtractedProposalDraft[] };
        }
      }
    } catch {
      /* fallback */
    }
  }

  // 3. Anthropic Claude API
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": process.env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-3-5-haiku-latest",
          max_tokens: 900,
          messages: [{ role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const json = await res.json();
        const rawText = (json?.content?.[0]?.text ?? "[]").replace(/```json|```/g, "").trim();
        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed)) {
          return { model: "claude-3-5-haiku", proposals: parsed as ExtractedProposalDraft[] };
        }
      }
    } catch {
      /* fallback */
    }
  }

  return null;
}

export async function processArticleExtraction(
  admin: SupabaseClient,
  articleId: string,
  cachedPersons?: PersonLookup[],
): Promise<{
  mentionsFound: number;
  proposalsCreated: number;
  modelName: string;
}> {
  const { data: article, error: artErr } = await admin
    .from("news_articles")
    .select("id, title, summary, content, published_at")
    .eq("id", articleId)
    .single();

  if (artErr || !article) {
    throw new Error("Artikel tidak ditemukan untuk diekstrak.");
  }

  await admin
    .from("news_articles")
    .update({ processing_status: "processing" })
    .eq("id", articleId);

  let persons = cachedPersons;
  if (!persons) {
    const { data: personRows } = await admin
      .from("persons")
      .select("id, full_name, slug, aliases")
      .eq("is_published", true)
      .limit(2000);
    persons = (personRows ?? []) as PersonLookup[];
  }
  const text = `${article.title}. ${article.summary ?? ""} ${article.content ?? ""}`;
  const mentions = matchPersonMentions(text, persons);

  // Simpan mentions
  for (const m of mentions) {
    await admin.from("article_mentions").upsert(
      {
        article_id: article.id,
        person_id: m.person.id,
        mentioned_name: m.mentionedName,
        match_confidence: Number(m.confidence.toFixed(4)),
        match_method: m.method,
        context: m.context.slice(0, 500),
        identity_reviewed: false,
      },
      { onConflict: "article_id,person_id,mentioned_name" },
    );
  }

  let modelName = "local-rule-v1";
  let drafts: ExtractedProposalDraft[] = [];

  if (mentions.length > 0) {
    const llmResult = await tryLlmExtraction(
      article,
      mentions.map((m) => m.person.full_name),
    );
    if (llmResult && llmResult.proposals.length > 0) {
      modelName = llmResult.model;
      drafts = llmResult.proposals;
    } else {
      drafts = heuristicExtractProposals(article, mentions);
    }
  }

  const { data: runRow } = await admin
    .from("extraction_runs")
    .insert({
      article_id: article.id,
      model_name: modelName,
      prompt_version: "v1",
      extracted_data: {
        mentions: mentions.map((m) => ({
          person_id: m.person.id,
          name: m.person.full_name,
          confidence: m.confidence,
          method: m.method,
        })),
        proposals: drafts,
      },
      processing_status: "completed",
    })
    .select("id")
    .single();

  let proposalsCreated = 0;
  for (const draft of drafts) {
    const matchedMention = mentions.find(
      (m) => m.person.full_name.toLowerCase() === (draft.person_name || "").toLowerCase(),
    ) ?? mentions[0];
    if (!matchedMention) continue;

    // Hindari duplikasi proposal untuk artikel + tokoh + judul yang sama
    const { data: existingLink } = await admin
      .from("proposed_update_sources")
      .select("proposed_update_id, proposed_updates!inner(person_id)")
      .eq("article_id", article.id)
      .limit(20);

    const alreadyHasPerson = (existingLink ?? []).some(
      (l) => (l.proposed_updates as unknown as { person_id?: string })?.person_id === matchedMention.person.id,
    );
    if (alreadyHasPerson) continue;

    const { data: propRow, error: propErr } = await admin
      .from("proposed_updates")
      .insert({
        extraction_run_id: runRow?.id ?? null,
        person_id: matchedMention.person.id,
        update_type: draft.update_type,
        target_table: draft.target_table || "track_records",
        target_id: null,
        operation: draft.operation || "insert",
        proposed_data: draft.proposed_data,
        confidence: Math.max(0, Math.min(1, Number(draft.confidence || 0.75))),
        status: "pending",
      })
      .select("id")
      .single();

    if (!propErr && propRow) {
      await admin.from("proposed_update_sources").insert({
        proposed_update_id: propRow.id,
        article_id: article.id,
        evidence_excerpt: (draft.evidence_excerpt || article.title).slice(0, 1000),
        relevance: "primary",
      });
      proposalsCreated += 1;
    }
  }

  await admin
    .from("news_articles")
    .update({ processing_status: "processed" })
    .eq("id", article.id);

  return {
    mentionsFound: mentions.length,
    proposalsCreated,
    modelName,
  };
}

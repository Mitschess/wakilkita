import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type EntityMatchResult,
  type ExtractedClaim,
  type ExtractedEvent,
  type ExtractedPolicyIssue,
  type PartyLookup,
  type PersonLookup,
  type PositionLookup,
  extractStructuredEntities,
} from "./matching";

export type { PartyLookup, PersonLookup, PositionLookup };

export interface PipelineLookups {
  persons: PersonLookup[];
  parties: PartyLookup[];
  positions: PositionLookup[];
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
    | "new_issue_stance"
    | "other";
  target_table: string;
  operation: "insert" | "update" | "close_appointment";
  confidence: number;
  evidence_excerpt: string;
  proposed_data: Record<string, unknown>;
}

interface LlmStructuredPayload {
  model: string;
  parties?: { name: string; confidence: number }[];
  positions?: { name: string; confidence: number }[];
  political_events?: ExtractedEvent[];
  claims?: ExtractedClaim[];
  policy_issues?: ExtractedPolicyIssue[];
  proposals: ExtractedProposalDraft[];
}

function heuristicExtractProposals(
  article: { title: string; summary: string | null; content: string | null; published_at: string | null },
  personMentions: EntityMatchResult[],
): ExtractedProposalDraft[] {
  const fullText = `${article.title}. ${article.summary ?? ""} ${article.content ?? ""}`.trim();
  const lower = fullText.toLowerCase();
  const proposals: ExtractedProposalDraft[] = [];

  for (const m of personMentions) {
    if (!m.entityId || m.method === "ambiguous" || m.method === "unmatched") continue;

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
      person_name: m.canonicalName,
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

function parseLlmJsonPayload(rawText: string, model: string): LlmStructuredPayload | null {
  const cleaned = rawText.replace(/```json|```/gi, "").trim();
  const parsed = JSON.parse(cleaned);
  if (Array.isArray(parsed)) {
    return { model, proposals: parsed as ExtractedProposalDraft[] };
  }
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    return {
      model,
      parties: Array.isArray(obj.parties) ? (obj.parties as { name: string; confidence: number }[]) : [],
      positions: Array.isArray(obj.positions) ? (obj.positions as { name: string; confidence: number }[]) : [],
      political_events: Array.isArray(obj.political_events) ? (obj.political_events as ExtractedEvent[]) : [],
      claims: Array.isArray(obj.claims) ? (obj.claims as ExtractedClaim[]) : [],
      policy_issues: Array.isArray(obj.policy_issues) ? (obj.policy_issues as ExtractedPolicyIssue[]) : [],
      proposals: Array.isArray(obj.proposals) ? (obj.proposals as ExtractedProposalDraft[]) : [],
    };
  }
  return null;
}

async function tryLlmExtraction(
  article: { title: string; summary: string | null; content: string | null },
  contextNames: { persons: string[]; parties: string[]; positions: string[] },
): Promise<{ result: LlmStructuredPayload | null; attemptedProvider: string | null; llmError: string | null }> {
  const prompt = `Analisis berita politik Indonesia berikut secara objektif.
Judul: ${article.title}
Isi/Ringkasan: ${(article.summary ?? article.content ?? "").slice(0, 2400)}

Referensi tokoh terdeteksi: ${contextNames.persons.join(", ") || "-"}
Referensi partai: ${contextNames.parties.join(", ") || "-"}
Referensi jabatan: ${contextNames.positions.join(", ") || "-"}

Balas HANYA JSON object valid dengan skema:
{
  "parties": [{"name":"...","confidence":0.0-1.0}],
  "positions": [{"name":"...","confidence":0.0-1.0}],
  "political_events": [{"type":"appointment|resignation|legislation|legal_case|election|policy|statement","summary":"...","confidence":0.0-1.0}],
  "claims": [{"speaker":"nama atau null","statement":"...","factualStatus":"confirmed|alleged|disputed|opinion","confidence":0.0-1.0}],
  "policy_issues": [{"topic":"...","keywords":["..."],"confidence":0.0-1.0}],
  "proposals": [{"person_name":"...","update_type":"new_track_record|appointment_change|new_promise_evidence|new_performance_metric|new_issue_stance","target_table":"track_records|appointments|promise_evidences|performance_metrics|issue_stances","operation":"insert|update","confidence":0.0-1.0,"evidence_excerpt":"kutipan singkat","proposed_data":{"title":"...","description":"...","category":"policy|achievement|controversy|legal_case|career|public_statement"}}]
}`;

  const errors: string[] = [];
  let attemptedProvider: string | null = null;

  // 1. Gemini API
  if (process.env.GEMINI_API_KEY) {
    attemptedProvider = "gemini-2.0-flash";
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
          signal: AbortSignal.timeout(15000),
        },
      );
      if (res.ok) {
        const json = await res.json();
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
        const parsed = parseLlmJsonPayload(rawText, "gemini-2.0-flash");
        if (parsed) return { result: parsed, attemptedProvider, llmError: null };
      } else {
        errors.push(`Gemini HTTP ${res.status}`);
      }
    } catch (e) {
      errors.push(`Gemini: ${e instanceof Error ? e.message : "error"}`);
    }
  }

  // 2. OpenAI / OpenAI-compatible (OpenAI, Groq, OpenRouter)
  const openAiKey = process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY || process.env.OPENROUTER_API_KEY;
  if (openAiKey) {
    const baseUrl =
      process.env.OPENAI_BASE_URL ||
      (process.env.GROQ_API_KEY && !process.env.OPENAI_API_KEY
        ? "https://api.groq.com/openai/v1"
        : process.env.OPENROUTER_API_KEY && !process.env.OPENAI_API_KEY
          ? "https://openrouter.ai/api/v1"
          : "https://api.openai.com/v1");
    const model =
      process.env.OPENAI_MODEL ||
      (process.env.GROQ_API_KEY && !process.env.OPENAI_API_KEY
        ? "llama-3.3-70b-versatile"
        : "gpt-4o-mini");
    attemptedProvider = model;
    try {
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.1,
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const json = await res.json();
        const rawText = json?.choices?.[0]?.message?.content ?? "{}";
        const parsed = parseLlmJsonPayload(rawText, model);
        if (parsed) return { result: parsed, attemptedProvider, llmError: null };
      } else {
        errors.push(`OpenAI/Compat HTTP ${res.status}`);
      }
    } catch (e) {
      errors.push(`OpenAI/Compat: ${e instanceof Error ? e.message : "error"}`);
    }
  }

  // 3. Anthropic Claude API
  if (process.env.ANTHROPIC_API_KEY) {
    attemptedProvider = "claude-3-5-haiku";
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
          max_tokens: 1200,
          messages: [{ role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const json = await res.json();
        const rawText = json?.content?.[0]?.text ?? "{}";
        const parsed = parseLlmJsonPayload(rawText, "claude-3-5-haiku");
        if (parsed) return { result: parsed, attemptedProvider, llmError: null };
      } else {
        errors.push(`Anthropic HTTP ${res.status}`);
      }
    } catch (e) {
      errors.push(`Anthropic: ${e instanceof Error ? e.message : "error"}`);
    }
  }

  return {
    result: null,
    attemptedProvider,
    llmError: errors.length > 0 ? errors.join("; ") : null,
  };
}

async function saveArticleMentions(
  admin: SupabaseClient,
  articleId: string,
  allMentions: EntityMatchResult[],
): Promise<void> {
  for (const m of allMentions) {
    const baseRow = {
      article_id: articleId,
      person_id: m.entityType === "person" ? m.entityId : null,
      mentioned_name: m.mentionedName,
      match_confidence: Number(m.confidence.toFixed(4)),
      match_method: m.method,
      context: m.context.slice(0, 500),
      identity_reviewed: false,
    };

    const extendedRow = {
      ...baseRow,
      entity_type: m.entityType,
      matched_entity_id: m.entityId,
      ambiguous_candidates: m.ambiguousCandidates ?? [],
    };

    const { error } = await admin.from("article_mentions").upsert(extendedRow, {
      onConflict: "article_id,entity_type,mentioned_name",
    });

    if (error && (error.code === "42703" || error.code === "PGRST204" || error.code === "42P10")) {
      // Kompatibel jika migrasi kolom baru belum dijalankan
      if (m.entityType === "person" && m.entityId) {
        await admin.from("article_mentions").upsert(baseRow, {
          onConflict: "article_id,person_id,mentioned_name",
        });
      }
    }
  }
}

export async function processArticleExtraction(
  admin: SupabaseClient,
  articleId: string,
  cachedLookupsOrPersons?: PipelineLookups | PersonLookup[],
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

  let lookups: PipelineLookups;
  if (Array.isArray(cachedLookupsOrPersons)) {
    const [{ data: partyRows }, { data: posRows }] = await Promise.all([
      admin.from("parties").select("id, name, short_name, slug").limit(100),
      admin.from("positions").select("id, name, slug").limit(200),
    ]);
    lookups = {
      persons: cachedLookupsOrPersons,
      parties: (partyRows ?? []) as PartyLookup[],
      positions: (posRows ?? []) as PositionLookup[],
    };
  } else if (cachedLookupsOrPersons) {
    lookups = cachedLookupsOrPersons;
  } else {
    const [{ data: personRows }, { data: partyRows }, { data: posRows }] = await Promise.all([
      admin.from("persons").select("id, full_name, slug, aliases").eq("is_published", true).limit(2000),
      admin.from("parties").select("id, name, short_name, slug").limit(100),
      admin.from("positions").select("id, name, slug").limit(200),
    ]);
    lookups = {
      persons: (personRows ?? []) as PersonLookup[],
      parties: (partyRows ?? []) as PartyLookup[],
      positions: (posRows ?? []) as PositionLookup[],
    };
  }

  const text = `${article.title}. ${article.summary ?? ""} ${article.content ?? ""}`;
  const structured = extractStructuredEntities(text, lookups);

  const allMentions: EntityMatchResult[] = [
    ...structured.persons,
    ...structured.parties,
    ...structured.positions,
    ...structured.unmatched,
  ];
  await saveArticleMentions(admin, article.id, allMentions);

  let modelName = "local-structured-v2";
  let drafts: ExtractedProposalDraft[] = [];
  let llmMeta: { attemptedProvider: string | null; llmError: string | null } = {
    attemptedProvider: null,
    llmError: null,
  };

  if (structured.persons.length > 0 || structured.parties.length > 0 || structured.positions.length > 0) {
    const llmAttempt = await tryLlmExtraction(article, {
      persons: structured.persons.map((p) => p.canonicalName),
      parties: structured.parties.map((p) => p.canonicalName),
      positions: structured.positions.map((p) => p.canonicalName),
    });
    llmMeta = { attemptedProvider: llmAttempt.attemptedProvider, llmError: llmAttempt.llmError };

    if (llmAttempt.result) {
      modelName = llmAttempt.result.model;
      if (llmAttempt.result.political_events?.length) {
        structured.politicalEvents = llmAttempt.result.political_events;
      }
      if (llmAttempt.result.claims?.length) {
        structured.claims = llmAttempt.result.claims;
      }
      if (llmAttempt.result.policy_issues?.length) {
        structured.policyIssues = llmAttempt.result.policy_issues;
      }
      drafts =
        llmAttempt.result.proposals.length > 0
          ? llmAttempt.result.proposals
          : heuristicExtractProposals(article, structured.persons);
    } else {
      drafts = heuristicExtractProposals(article, structured.persons);
    }
  }

  const { data: runRow } = await admin
    .from("extraction_runs")
    .insert({
      article_id: article.id,
      model_name: modelName,
      prompt_version: "v2",
      extracted_data: {
        llm: {
          configured: Boolean(
            process.env.GEMINI_API_KEY ||
              process.env.OPENAI_API_KEY ||
              process.env.GROQ_API_KEY ||
              process.env.OPENROUTER_API_KEY ||
              process.env.ANTHROPIC_API_KEY,
          ),
          attemptedProvider: llmMeta.attemptedProvider,
          error: llmMeta.llmError,
        },
        entities: {
          persons: structured.persons.map((m) => ({
            entity_id: m.entityId,
            name: m.canonicalName,
            mentioned_name: m.mentionedName,
            confidence: m.confidence,
            method: m.method,
            ambiguous_candidates: m.ambiguousCandidates,
          })),
          parties: structured.parties.map((m) => ({
            party_id: m.entityId,
            name: m.canonicalName,
            confidence: m.confidence,
            method: m.method,
          })),
          positions: structured.positions.map((m) => ({
            position_id: m.entityId,
            name: m.canonicalName,
            confidence: m.confidence,
            method: m.method,
          })),
          unmatched: structured.unmatched.map((u) => ({
            name: u.mentionedName,
            confidence: u.confidence,
            context: u.context,
          })),
        },
        political_events: structured.politicalEvents,
        claims: structured.claims,
        policy_issues: structured.policyIssues,
        proposals: drafts,
      },
      processing_status: "completed",
    })
    .select("id")
    .single();

  let proposalsCreated = 0;
  for (const draft of drafts) {
    const matchedMention =
      structured.persons.find(
        (m) => m.entityId && m.canonicalName.toLowerCase() === (draft.person_name || "").toLowerCase(),
      ) ?? structured.persons.find((m) => Boolean(m.entityId));
    if (!matchedMention?.entityId) continue;

    const { data: existingLink } = await admin
      .from("proposed_update_sources")
      .select("proposed_update_id, proposed_updates!inner(person_id)")
      .eq("article_id", article.id)
      .limit(20);

    const alreadyHasPerson = (existingLink ?? []).some(
      (l) => (l.proposed_updates as unknown as { person_id?: string })?.person_id === matchedMention.entityId,
    );
    if (alreadyHasPerson) continue;

    const { data: propRow, error: propErr } = await admin
      .from("proposed_updates")
      .insert({
        extraction_run_id: runRow?.id ?? null,
        person_id: matchedMention.entityId,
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
    mentionsFound: allMentions.length,
    proposalsCreated,
    modelName,
  };
}

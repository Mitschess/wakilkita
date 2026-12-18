export interface PersonLookup {
  id: string;
  full_name: string;
  slug: string;
  aliases: string[];
}

export interface PartyLookup {
  id: string;
  name: string;
  short_name: string | null;
  slug: string | null;
}

export interface PositionLookup {
  id: string;
  name: string;
  slug: string | null;
}

export interface EntityMatchResult {
  entityType: "person" | "party" | "position" | "issue";
  entityId: string | null;
  canonicalName: string;
  mentionedName: string;
  confidence: number;
  method: "exact_name" | "alias" | "entity_matching" | "ambiguous" | "unmatched";
  context: string;
  ambiguousCandidates?: { id: string; name: string; score: number }[];
}

export interface ExtractedEvent {
  type: "appointment" | "resignation" | "legislation" | "legal_case" | "election" | "policy" | "statement";
  summary: string;
  confidence: number;
}

export interface ExtractedClaim {
  speaker: string | null;
  statement: string;
  factualStatus: "confirmed" | "alleged" | "disputed" | "opinion";
  confidence: number;
}

export interface ExtractedPolicyIssue {
  topic: string;
  keywords: string[];
  confidence: number;
}

export interface StructuredExtractionOutput {
  persons: EntityMatchResult[];
  parties: EntityMatchResult[];
  positions: EntityMatchResult[];
  unmatched: EntityMatchResult[];
  politicalEvents: ExtractedEvent[];
  claims: ExtractedClaim[];
  policyIssues: ExtractedPolicyIssue[];
}

const HONORIFIC_REGEX =
  /\b(h\.|hj\.|dr\.|drs\.|dra\.|ir\.|prof\.|kh\.|k\.h\.|s\.h\.|m\.h\.|s\.e\.|m\.m\.|s\.ip\.|m\.si\.|ph\.d\.?)\b/gi;

const COMMON_FIRST_NAMES = new Set([
  "muhammad", "mohammad", "mohamad", "ahmad", "achmad", "abdul", "andi", "siti",
  "sri", "nur", "agus", "budi", "dedi", "eko", "hendra", "indrawan", "joko",
  "putu", "made", "nyoman", "ketut", "wayan", "komang", "kadek", "teuku", "cut",
]);

export function normalizeEntityText(s: string): string {
  return s
    .replace(HONORIFIC_REGEX, " ")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findWholePhraseIndex(haystack: string, phrase: string): number {
  const clean = phrase.trim();
  if (clean.length < 2) return -1;
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(clean)}(?:$|[^a-z0-9])`, "i");
  const m = re.exec(haystack);
  if (!m) return -1;
  return m.index + (m[0].toLowerCase().indexOf(clean.toLowerCase()));
}

function snippetAround(text: string, idx: number): string {
  if (idx < 0) return text.slice(0, 220).trim();
  const start = Math.max(0, idx - 80);
  const end = Math.min(text.length, idx + 180);
  return text.slice(start, end).trim();
}

/**
 * Pencocokan tokoh berbasis word-boundary + token khas + deteksi nama ambigu.
 * Tidak lagi mencocokkan substring mentah yang rawan false positive.
 */
export function matchPersonMentions(
  text: string,
  persons: PersonLookup[],
): EntityMatchResult[] {
  const normText = normalizeEntityText(text);
  const tokenFreq = new Map<string, number>();

  const prepared = persons.map((p) => {
    const cleanFull = normalizeEntityText(p.full_name);
    const tokens = cleanFull
      .split(" ")
      .filter((t) => t.length >= 3 && !COMMON_FIRST_NAMES.has(t));
    for (const t of new Set(tokens)) {
      tokenFreq.set(t, (tokenFreq.get(t) ?? 0) + 1);
    }
    return { p, cleanFull, tokens };
  });

  type CandidateHit = {
    person: PersonLookup;
    mentionedName: string;
    confidence: number;
    method: "exact_name" | "alias" | "entity_matching";
    idx: number;
  };

  const hitsByMention = new Map<string, CandidateHit[]>();

  for (const item of prepared) {
    const { p, cleanFull, tokens } = item;
    let idx = cleanFull.length >= 5 ? findWholePhraseIndex(normText, cleanFull) : -1;
    let method: "exact_name" | "alias" | "entity_matching" = "exact_name";
    let matchedPhrase = p.full_name;
    let confidence = 0.96;

    if (idx === -1 && p.aliases?.length) {
      for (const alias of p.aliases) {
        const cleanAlias = normalizeEntityText(alias);
        if (cleanAlias.length < 4) continue;
        const aIdx = findWholePhraseIndex(normText, cleanAlias);
        if (aIdx !== -1) {
          idx = aIdx;
          method = "alias";
          matchedPhrase = alias;
          confidence = 0.88;
          break;
        }
      }
    }

    // Cek pasangan 2 token berurutan (mis. "Anies Baswedan", "Prabowo Subianto") dengan word-boundary
    if (idx === -1 && tokens.length >= 2) {
      const twoWord = `${tokens[0]} ${tokens[1]}`;
      const tIdx = findWholePhraseIndex(normText, twoWord);
      if (tIdx !== -1) {
        idx = tIdx;
        method = "entity_matching";
        matchedPhrase = twoWord;
        confidence = 0.82;
      }
    }

    // Token tunggal yang sangat khas (muncul 1x di database & panjang >= 7)
    if (idx === -1 && tokens.length >= 1) {
      for (const tok of tokens) {
        if (tok.length >= 7 && (tokenFreq.get(tok) ?? 0) === 1) {
          const sIdx = findWholePhraseIndex(normText, tok);
          if (sIdx !== -1) {
            idx = sIdx;
            method = "entity_matching";
            matchedPhrase = tok;
            confidence = 0.72;
            break;
          }
        }
      }
    }

    if (idx !== -1) {
      const key = normalizeEntityText(matchedPhrase);
      const list = hitsByMention.get(key) ?? [];
      list.push({ person: p, mentionedName: matchedPhrase, confidence, method, idx });
      hitsByMention.set(key, list);
    }
  }

  const results: EntityMatchResult[] = [];
  const usedPersonIds = new Set<string>();

  for (const [, candidates] of hitsByMention) {
    candidates.sort((a, b) => b.confidence - a.confidence);
    // Jika ada >=2 orang berbeda dengan skor sama/hampir sama untuk frasa yang sama -> tandai ambigu
    const top = candidates[0];
    const closeRivals = candidates.filter(
      (c) => c.person.id !== top.person.id && c.confidence >= top.confidence - 0.06,
    );

    if (closeRivals.length > 0) {
      results.push({
        entityType: "person",
        entityId: null,
        canonicalName: top.mentionedName,
        mentionedName: top.mentionedName,
        confidence: Number((top.confidence * 0.65).toFixed(4)),
        method: "ambiguous",
        context: snippetAround(text, top.idx),
        ambiguousCandidates: [top, ...closeRivals].slice(0, 5).map((c) => ({
          id: c.person.id,
          name: c.person.full_name,
          score: c.confidence,
        })),
      });
      continue;
    }

    if (usedPersonIds.has(top.person.id)) continue;
    usedPersonIds.add(top.person.id);

    results.push({
      entityType: "person",
      entityId: top.person.id,
      canonicalName: top.person.full_name,
      mentionedName: top.mentionedName,
      confidence: top.confidence,
      method: top.method,
      context: snippetAround(text, top.idx),
    });
  }

  return results.sort((a, b) => b.confidence - a.confidence).slice(0, 8);
}

export function matchPartyMentions(
  text: string,
  parties: PartyLookup[],
): EntityMatchResult[] {
  const normText = normalizeEntityText(text);
  const results: EntityMatchResult[] = [];
  const seen = new Set<string>();

  for (const party of parties) {
    const candidates = [
      { label: party.name, method: "exact_name" as const, conf: 0.95 },
      ...(party.short_name
        ? [{ label: party.short_name, method: "alias" as const, conf: 0.9 }]
        : []),
    ];
    // Tambahan alias umum PDIP
    if (party.short_name?.toLowerCase().includes("pdi")) {
      candidates.push({ label: "PDIP", method: "alias", conf: 0.9 });
    }

    for (const cand of candidates) {
      const clean = normalizeEntityText(cand.label);
      if (clean.length < 3) continue;
      const idx = findWholePhraseIndex(normText, clean);
      if (idx !== -1 && !seen.has(party.id)) {
        seen.add(party.id);
        results.push({
          entityType: "party",
          entityId: party.id,
          canonicalName: party.short_name || party.name,
          mentionedName: cand.label,
          confidence: cand.conf,
          method: cand.method,
          context: snippetAround(text, idx),
        });
        break;
      }
    }
  }

  return results;
}

export function matchPositionMentions(
  text: string,
  positions: PositionLookup[],
): EntityMatchResult[] {
  const normText = normalizeEntityText(text);
  const results: EntityMatchResult[] = [];
  const seen = new Set<string>();

  for (const pos of positions) {
    const clean = normalizeEntityText(pos.name);
    if (clean.length < 4) continue;
    const idx = findWholePhraseIndex(normText, clean);
    if (idx !== -1 && !seen.has(pos.id)) {
      seen.add(pos.id);
      results.push({
        entityType: "position",
        entityId: pos.id,
        canonicalName: pos.name,
        mentionedName: pos.name,
        confidence: 0.88,
        method: "exact_name",
        context: snippetAround(text, idx),
      });
    }
  }

  return results;
}

/**
 * Deteksi nama tokoh yang disebut bersama gelar jabatan (mis. "Menteri X", "Gubernur Y")
 * namun belum ada di tabel persons, agar ditandai sebagai `unmatched`.
 */
export function detectUnmatchedPoliticalFigures(
  text: string,
  matchedPersons: EntityMatchResult[],
): EntityMatchResult[] {
  const matchedNorm = new Set(
    matchedPersons.flatMap((m) => [
      normalizeEntityText(m.canonicalName),
      normalizeEntityText(m.mentionedName),
    ]),
  );
  const pattern =
    /\b(?:Presiden|Wakil Presiden|Menteri|Gubernur|Bupati|Wali Kota|Ketua DPR|Ketua Umum|Komisioner KPU)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/g;

  const out: EntityMatchResult[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text)) !== null) {
    const candidateName = m[1].trim();
    const norm = normalizeEntityText(candidateName);
    if (norm.length < 5 || seen.has(norm)) continue;
    const alreadyMatched = [...matchedNorm].some((k) => k.includes(norm) || norm.includes(k));
    if (alreadyMatched) continue;
    seen.add(norm);
    out.push({
      entityType: "person",
      entityId: null,
      canonicalName: candidateName,
      mentionedName: candidateName,
      confidence: 0.55,
      method: "unmatched",
      context: snippetAround(text, m.index),
    });
  }
  return out.slice(0, 5);
}

const POLICY_ISSUE_RULES: { topic: string; pattern: RegExp; keywords: string[] }[] = [
  {
    topic: "Korupsi & Tata Kelola",
    pattern: /\b(kpk|korupsi|suap|gratifikasi|perampasan aset|transparansi)\b/i,
    keywords: ["kpk", "korupsi", "tata kelola"],
  },
  {
    topic: "Ekonomi & APBN",
    pattern: /\b(apbn|apbd|inflasi|pajak|subsidi|umkm|investasi|hilirisasi)\b/i,
    keywords: ["ekonomi", "apbn", "pajak"],
  },
  {
    topic: "Pemilu & Demokrasi",
    pattern: /\b(pemilu|pilkada|kpu|bawaslu|rekapitulasi|dpt|sengketa pemilu|ambang batas)\b/i,
    keywords: ["pemilu", "kpu", "demokrasi"],
  },
  {
    topic: "Lingkungan & Energi",
    pattern: /\b(iklim|emisi|energi terbarukan|tambang|deforestasi|polusi)\b/i,
    keywords: ["lingkungan", "energi", "iklim"],
  },
  {
    topic: "Pendidikan & Kesehatan",
    pattern: /\b(pendidikan|kurikulum|guru|stunting|bpjs|kesehatan|makan bergizi)\b/i,
    keywords: ["pendidikan", "kesehatan", "bpjs"],
  },
  {
    topic: "Hukum & HAM",
    pattern: /\b(mahkamah konstitusi|mk|ruu|undang-undang|kuhp|ham|pengadilan)\b/i,
    keywords: ["hukum", "ruu", "mk"],
  },
];

export function extractStructuredEntities(
  text: string,
  lookups: {
    persons: PersonLookup[];
    parties: PartyLookup[];
    positions: PositionLookup[];
  },
): StructuredExtractionOutput {
  const persons = matchPersonMentions(text, lookups.persons);
  const parties = matchPartyMentions(text, lookups.parties);
  const positions = matchPositionMentions(text, lookups.positions);
  const unmatched = detectUnmatchedPoliticalFigures(text, persons);

  const politicalEvents: ExtractedEvent[] = [];
  if (/\b(dilantik|resmi menjabat|ditunjuk sebagai|pelantikan|paw)\b/i.test(text)) {
    politicalEvents.push({
      type: "appointment",
      summary: "Pelantikan / penetapan jabatan pejabat publik.",
      confidence: 0.84,
    });
  }
  if (/\b(mengundurkan diri|diberhentikan|dicopot|selesai masa jabatan)\b/i.test(text)) {
    politicalEvents.push({
      type: "resignation",
      summary: "Perubahan atau berakhirnya masa jabatan pejabat publik.",
      confidence: 0.82,
    });
  }
  if (/\b(disahkan|paripurna|mengesahkan ruu|perpres|undang-undang)\b/i.test(text)) {
    politicalEvents.push({
      type: "legislation",
      summary: "Pembahasan atau pengesahan regulasi/undang-undang.",
      confidence: 0.8,
    });
  }
  if (/\b(kpk|kejaksaan|tersangka|ditahan|sidang korupsi|gugatan mk)\b/i.test(text)) {
    politicalEvents.push({
      type: "legal_case",
      summary: "Proses hukum atau perkara di lembaga peradilan/KPK.",
      confidence: 0.79,
    });
  }

  const claims: ExtractedClaim[] = [];
  const quoteMatches = text.match(/["“]([^"”]{20,240})["”]/g) ?? [];
  for (const q of quoteMatches.slice(0, 3)) {
    claims.push({
      speaker: persons.find((p) => p.entityId)?.canonicalName ?? null,
      statement: q.replace(/^["“]|["”]$/g, "").trim(),
      factualStatus: /\b(diduga|dugaan|tuding)\b/i.test(text) ? "alleged" : "confirmed",
      confidence: 0.74,
    });
  }

  const policyIssues: ExtractedPolicyIssue[] = [];
  for (const rule of POLICY_ISSUE_RULES) {
    if (rule.pattern.test(text)) {
      policyIssues.push({
        topic: rule.topic,
        keywords: rule.keywords,
        confidence: 0.8,
      });
    }
  }

  return {
    persons,
    parties,
    positions,
    unmatched,
    politicalEvents,
    claims,
    policyIssues,
  };
}

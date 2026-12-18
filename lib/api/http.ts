import { NextResponse } from "next/server";

export interface PaginationParams {
  page: number;
  limit: number;
  from: number;
  to: number;
}

export interface ApiMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  source?: "supabase" | "static";
  [key: string]: unknown;
}

export function ok<T>(data: T, meta?: ApiMeta, status = 200) {
  return NextResponse.json(meta ? { ok: true, data, meta } : { ok: true, data }, { status });
}

export function fail(status: number, code: string, message: string, details?: unknown) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status },
  );
}

export function parsePagination(
  searchParams: URLSearchParams,
  defaultLimit = 20,
  maxLimit = 100,
): PaginationParams {
  const rawPage = Number(searchParams.get("page") ?? "1");
  const rawLimit = Number(searchParams.get("limit") ?? String(defaultLimit));
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), maxLimit)
      : defaultLimit;
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  return { page, limit, from, to };
}

export function parseSort(
  searchParams: URLSearchParams,
  allowed: readonly string[],
  defaultField: string,
  defaultAsc = true,
): { field: string; ascending: boolean } {
  const rawField = searchParams.get("sort") ?? defaultField;
  const field = allowed.includes(rawField) ? rawField : defaultField;
  const rawOrder = (searchParams.get("order") ?? "").toLowerCase();
  const ascending = rawOrder === "asc" ? true : rawOrder === "desc" ? false : defaultAsc;
  return { field, ascending };
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Sanitasi term pencarian agar aman dipakai di filter PostgREST `.ilike` / `.or(...)`
 * dan tidak bisa menyisipkan operator PostgREST (koma, kurung, wildcard liar).
 */
export function sanitizeSearchTerm(raw: string, maxLen = 120): string {
  return raw
    .trim()
    .slice(0, maxLen)
    .replace(/[,()*\\"']/g, " ")
    .replace(/\\/g, "")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildIlikeOr(columns: readonly string[], rawQuery: string): string | null {
  const safe = sanitizeSearchTerm(rawQuery);
  if (!safe || columns.length === 0) return null;
  return columns.map((col) => `${col}.ilike.%${safe}%`).join(",");
}

export function parseBooleanParam(
  searchParams: URLSearchParams,
  key: string,
): boolean | undefined {
  const raw = searchParams.get(key);
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return undefined;
}

export function mockDisabledResponse() {
  return fail(
    503,
    "SUPABASE_NOT_CONFIGURED",
    "Supabase belum dikonfigurasi. Aktifkan WAKILKITA_ALLOW_MOCK_FALLBACK=true jika ingin memakai data mock secara eksplisit.",
  );
}

export function totalPagesFor(total: number, limit: number): number {
  return Math.max(1, Math.ceil(total / limit));
}

export async function parseJsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function requireString(
  obj: Record<string, unknown>,
  field: string,
  maxLen = 500,
): string | null {
  const v = obj[field];
  if (typeof v !== "string") return null;
  const trimmed = v.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  return trimmed;
}

export function optionalString(
  obj: Record<string, unknown>,
  field: string,
  maxLen = 5000,
): string | null | undefined {
  if (!(field in obj)) return undefined;
  const v = obj[field];
  if (v === null) return null;
  if (typeof v !== "string") return undefined;
  const trimmed = v.trim();
  if (!trimmed) return null;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

export function optionalStringArray(
  obj: Record<string, unknown>,
  field: string,
): string[] | undefined {
  if (!(field in obj)) return undefined;
  const v = obj[field];
  if (!Array.isArray(v)) return undefined;
  return v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim());
}

export function optionalBoolean(
  obj: Record<string, unknown>,
  field: string,
): boolean | undefined {
  if (!(field in obj)) return undefined;
  return typeof obj[field] === "boolean" ? (obj[field] as boolean) : undefined;
}

export function optionalNumber(
  obj: Record<string, unknown>,
  field: string,
): number | null | undefined {
  if (!(field in obj)) return undefined;
  const v = obj[field];
  if (v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function optionalIsoDate(
  obj: Record<string, unknown>,
  field: string,
): string | null | undefined {
  if (!(field in obj)) return undefined;
  const v = obj[field];
  if (v === null || v === "") return null;
  if (typeof v !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined;
}

export function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function handleSupabaseError(error: {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}) {
  const code = error.code ?? "DB_ERROR";
  const message = error.message ?? "Terjadi kesalahan pada database.";

  if (code === "PGRST116") return fail(404, "NOT_FOUND", "Data tidak ditemukan.");
  if (code === "23505") return fail(409, "CONFLICT", "Data duplikat sudah ada.", error.details);
  if (code === "23503") return fail(400, "INVALID_REFERENCE", "Referensi relasi tidak valid.", error.details);
  if (code === "22P02" || code === "23514") {
    return fail(400, "VALIDATION_ERROR", message, error.details ?? error.hint);
  }
  if (code === "42501") {
    return fail(403, "FORBIDDEN", "Akses ditolak oleh kebijakan izin database.");
  }

  return fail(500, code, message, error.details);
}

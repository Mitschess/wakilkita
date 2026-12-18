import test from "node:test";
import assert from "node:assert/strict";
import {
  buildIlikeOr,
  isUuid,
  optionalIsoDate,
  optionalNumber,
  optionalString,
  parseBooleanParam,
  parsePagination,
  parseSort,
  requireString,
  sanitizeSearchTerm,
  totalPagesFor,
} from "../lib/api/http";
import { isMockFallbackAllowed } from "../lib/supabase/env";
import { calculateQuizResults } from "../lib/quiz";

test("sanitizeSearchTerm mencegah injeksi operator PostgREST dan escape LIKE", () => {
  assert.equal(sanitizeSearchTerm("Prabowo,is_published.eq.true"), "Prabowo is\\_published.eq.true");
  assert.equal(sanitizeSearchTerm("Anies(abc)*"), "Anies abc");
  assert.equal(sanitizeSearchTerm("100%_demo\\test"), "100\\%\\_demo test");
  assert.equal(sanitizeSearchTerm("   ,,,()***   "), "");
});

test("buildIlikeOr menghasilkan filter aman atau null jika kosong", () => {
  assert.equal(
    buildIlikeOr(["full_name", "slug"], "Ganjar"),
    "full_name.ilike.%Ganjar%,slug.ilike.%Ganjar%",
  );
  assert.equal(buildIlikeOr(["full_name"], ",,,()*"), null);
});

test("parsePagination memvalidasi batas page dan limit", () => {
  const sp1 = new URLSearchParams("page=-2&limit=999");
  assert.deepEqual(parsePagination(sp1, 20, 100), { page: 1, limit: 100, from: 0, to: 99 });

  const sp2 = new URLSearchParams("page=3&limit=15");
  assert.deepEqual(parsePagination(sp2, 20, 100), { page: 3, limit: 15, from: 30, to: 44 });
  assert.equal(totalPagesFor(45, 15), 3);
  assert.equal(totalPagesFor(0, 15), 1);
});

test("parseSort hanya mengizinkan kolom pada whitelist", () => {
  const allowed = ["full_name", "updated_at"] as const;
  assert.deepEqual(parseSort(new URLSearchParams("sort=drop_table&order=desc"), allowed, "full_name", true), {
    field: "full_name",
    ascending: false,
  });
  assert.deepEqual(parseSort(new URLSearchParams("sort=updated_at&order=asc"), allowed, "full_name", false), {
    field: "updated_at",
    ascending: true,
  });
});

test("validator input requireString, optionalString, optionalIsoDate, optionalNumber, isUuid", () => {
  assert.equal(isUuid("86afcad8-2143-4334-8747-c8cf3471b511"), true);
  assert.equal(isUuid("not-a-uuid"), false);

  const obj = {
    name: "  WakilKita  ",
    empty: "   ",
    date: "2026-12-18T10:00:00Z",
    badDate: "18-12-2026",
    num: "42",
    badNum: "abc",
  };
  assert.equal(requireString(obj, "name"), "WakilKita");
  assert.equal(requireString(obj, "empty"), null);
  assert.equal(optionalString(obj, "empty"), null);
  assert.equal(optionalString(obj, "missing"), undefined);
  assert.equal(optionalIsoDate(obj, "date"), "2026-12-18");
  assert.equal(optionalIsoDate(obj, "badDate"), undefined);
  assert.equal(optionalNumber(obj, "num"), 42);
  assert.equal(optionalNumber(obj, "badNum"), undefined);
  assert.equal(parseBooleanParam(new URLSearchParams("is_published=true"), "is_published"), true);
  assert.equal(parseBooleanParam(new URLSearchParams("is_published=false"), "is_published"), false);
  assert.equal(parseBooleanParam(new URLSearchParams("is_published=other"), "is_published"), undefined);
});

test("isMockFallbackAllowed default false jika flag tidak diset eksplisit", () => {
  const prev = process.env.WAKILKITA_ALLOW_MOCK_FALLBACK;
  delete process.env.WAKILKITA_ALLOW_MOCK_FALLBACK;
  assert.equal(isMockFallbackAllowed(), false);
  process.env.WAKILKITA_ALLOW_MOCK_FALLBACK = "true";
  assert.equal(isMockFallbackAllowed(), true);
  if (prev === undefined) delete process.env.WAKILKITA_ALLOW_MOCK_FALLBACK;
  else process.env.WAKILKITA_ALLOW_MOCK_FALLBACK = prev;
});

test("calculateQuizResults menghitung skor dan persentase dengan benar", () => {
  const questions = [
    {
      id: "q1",
      slug: "q1",
      category: "ekonomi",
      categoryLabel: "Ekonomi",
      categoryIcon: "",
      question: "Test?",
      options: [
        { id: "a", text: "A", scores: { "c-001": 3, "c-003": 1 } },
        { id: "b", text: "B", scores: { "c-001": 1, "c-003": 3 } },
      ],
    },
  ];
  const res = calculateQuizResults(questions, { q1: "a" });
  assert.equal(res[0].candidateId, "c-001");
  assert.equal(res[0].matchPercentage, 100);
  assert.equal(res[1].candidateId, "c-003");
  assert.equal(res[1].matchPercentage, 33);
});

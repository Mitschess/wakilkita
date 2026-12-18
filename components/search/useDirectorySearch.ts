"use client";

import { useEffect, useMemo, useState } from "react";
import type { Candidate } from "@/lib/types";
import type { Party } from "@/lib/data/parties";
import { createInitialAvatar } from "@/lib/avatar";

export interface SearchResult {
  id: string;
  group: "Halaman" | "Pejabat & kandidat" | "Partai";
  title: string;
  subtitle?: string;
  href: string;
  image?: string;
}

interface DirectoryData {
  people: Candidate[];
  parties: Party[];
}

// Data direktori (1.100+ profil) dimuat sekali, hanya saat pencarian dipakai.
let cache: Promise<DirectoryData> | null = null;
function loadDirectory() {
  cache ??= Promise.all([import("@/lib/data/candidates"), import("@/lib/data/parties")]).then(([c, p]) => ({
    people: c.mockCandidates,
    parties: p.mockParties,
  }));
  return cache;
}

export const normalizeSearch = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export function useDirectorySearch(
  query: string,
  { enabled = true, people = 8, parties = 3, pages = [] as SearchResult[] } = {},
) {
  const [data, setData] = useState<DirectoryData | null>(null);

  useEffect(() => {
    if (!enabled || data) return;
    let alive = true;
    loadDirectory().then((d) => {
      if (alive) setData(d);
    });
    return () => {
      alive = false;
    };
  }, [enabled, data]);

  const results = useMemo<SearchResult[]>(() => {
    const q = normalizeSearch(query);
    if (!q) return pages.slice(0, 5);
    const words = q.split(" ");
    const match = (text: string) => {
      const t = normalizeSearch(text);
      return words.every((w) => t.includes(w));
    };
    const pageHits = pages.filter((p) => match(`${p.title} ${p.subtitle ?? ""}`));
    const personHits = (data?.people ?? [])
      .filter((c) =>
        match(
          `${c.name} ${c.party.shortName} ${c.currentOffice?.title ?? ""} ${c.constituency.name} ${c.constituency.province}`,
        ),
      )
      .sort((a, b) => Number(normalizeSearch(b.name).startsWith(q)) - Number(normalizeSearch(a.name).startsWith(q)))
      .slice(0, people)
      .map<SearchResult>((c) => ({
        id: c.id,
        group: "Pejabat & kandidat",
        title: c.name,
        subtitle: `${c.currentOffice?.title ?? c.constituency.name} · ${c.party.shortName}`,
        href: `/kandidat/${c.slug}`,
        image: c.photoUrl || createInitialAvatar(c.name),
      }));
    const partyHits = (data?.parties ?? [])
      .filter((p) => match(`${p.name} ${p.shortName}`))
      .slice(0, parties)
      .map<SearchResult>((p) => ({
        id: p.id,
        group: "Partai",
        title: p.name,
        subtitle: `${p.dprSeats2024} kursi DPR`,
        href: `/partai/${p.slug}`,
        image: p.logoUrl,
      }));
    return [...personHits, ...partyHits, ...pageHits];
  }, [query, data, people, parties, pages]);

  return { results, loading: enabled && !data };
}

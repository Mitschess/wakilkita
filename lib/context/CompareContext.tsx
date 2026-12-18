"use client";

import React, { createContext, useContext, useState, useCallback } from "react";
import { Candidate } from "@/lib/types";
import { mockCandidates } from "@/lib/data/candidates";

interface CompareContextValue {
  selectedIds: string[];
  addCandidate: (id: string, candidate?: Candidate) => void;
  removeCandidate: (id: string) => void;
  toggleCandidate: (id: string, candidate?: Candidate) => void;
  isSelected: (id: string) => boolean;
  clearAll: () => void;
  /** Ganti seluruh pilihan sekaligus (maks. 4). */
  replaceAll: (ids: string[], candidates?: Candidate[]) => void;
  selectedCandidates: Candidate[];
}

const CompareContext = createContext<CompareContextValue | null>(null);

export function CompareProvider({ children }: { children: React.ReactNode }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [cache, setCache] = useState<Record<string, Candidate>>({});

  const remember = useCallback((candidate?: Candidate) => {
    if (!candidate) return;
    setCache((prev) => ({ ...prev, [candidate.id]: candidate }));
  }, []);

  const addCandidate = useCallback((id: string, candidate?: Candidate) => {
    remember(candidate);
    setSelectedIds((prev) => {
      if (prev.includes(id) || prev.length >= 4) return prev;
      return [...prev, id];
    });
  }, [remember]);

  const removeCandidate = useCallback((id: string) => {
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  }, []);

  const toggleCandidate = useCallback((id: string, candidate?: Candidate) => {
    remember(candidate);
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev; // max 4
      return [...prev, id];
    });
  }, [remember]);

  const isSelected = useCallback(
    (id: string) => selectedIds.includes(id),
    [selectedIds],
  );

  const clearAll = useCallback(() => setSelectedIds([]), []);
  const replaceAll = useCallback((ids: string[], candidates?: Candidate[]) => {
    if (candidates?.length) {
      setCache((prev) => {
        const next = { ...prev };
        for (const c of candidates) next[c.id] = c;
        return next;
      });
    }
    setSelectedIds(Array.from(new Set(ids)).slice(0, 4));
  }, []);

  const selectedCandidates = selectedIds
    .map((id) => cache[id] ?? mockCandidates.find((c) => c.id === id || c.slug === id))
    .filter(Boolean) as Candidate[];

  return (
    <CompareContext.Provider
      value={{
        selectedIds,
        addCandidate,
        removeCandidate,
        toggleCandidate,
        isSelected,
        clearAll,
        replaceAll,
        selectedCandidates,
      }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare(): CompareContextValue {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error("useCompare must be used within <CompareProvider>");
  return ctx;
}

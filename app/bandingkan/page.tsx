import { fetchAllCandidatesSummary, fetchCandidatesByIdsOrSlugs } from "@/lib/db/repository";
import { CompareClient } from "@/components/bandingkan/CompareClient";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function CandidateComparisonPage({ searchParams }: Props) {
  const sp = await searchParams;
  const ids = ["c1", "c2", "c3", "c4"]
    .map((k) => {
      const v = sp[k];
      return typeof v === "string" ? v : Array.isArray(v) ? v[0] : undefined;
    })
    .filter((v): v is string => Boolean(v));

  const uniqueIds = Array.from(new Set(ids));
  const [{ candidates }, compared] = await Promise.all([
    fetchAllCandidatesSummary(),
    uniqueIds.length >= 2 ? fetchCandidatesByIdsOrSlugs(uniqueIds) : Promise.resolve([]),
  ]);

  return <CompareClient candidates={candidates} compared={compared} />;
}

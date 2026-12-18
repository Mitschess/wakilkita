import { fetchAllCandidatesSummary } from "@/lib/db/repository";
import { CandidateDirectoryClient } from "@/components/kandidat/CandidateDirectoryClient";

export const dynamic = "force-dynamic";

export default async function CandidateListPage() {
  const { candidates } = await fetchAllCandidatesSummary();
  return <CandidateDirectoryClient candidates={candidates} />;
}

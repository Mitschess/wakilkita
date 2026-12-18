import { fetchAllIssues, fetchAllIssueStancesWithCandidates } from "@/lib/db/repository";
import { IssuesClient } from "@/components/isu/IssuesClient";

export const dynamic = "force-dynamic";

export default async function StrategicIssuesPage() {
  const [{ issues }, stancesByIssue] = await Promise.all([
    fetchAllIssues(),
    fetchAllIssueStancesWithCandidates(),
  ]);

  return <IssuesClient issues={issues} stancesByIssue={stancesByIssue} />;
}

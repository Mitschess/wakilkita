import { fetchAllArticles, fetchAllGlossary } from "@/lib/db/repository";
import { LiteracyClient } from "@/components/literasi/LiteracyClient";

export const dynamic = "force-dynamic";

export default async function LiteracyCenterPage() {
  const [{ articles }, { glossary }] = await Promise.all([
    fetchAllArticles(),
    fetchAllGlossary(),
  ]);

  return <LiteracyClient articles={articles} glossary={glossary} />;
}

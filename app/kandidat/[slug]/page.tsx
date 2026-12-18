export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  fetchAllCandidatesSummary,
  fetchAllParties,
  fetchCandidateBySlug,
} from "@/lib/db/repository";
import { CandidateProfile } from "@/components/candidate/CandidateProfile";
import { CandidateCard } from "@/components/candidate/CandidateCard";
import { ArrowLink, Container, SectionHeading } from "@/components/ui/kit";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const candidate = await fetchCandidateBySlug(slug);
  if (!candidate) return { title: "Profil tidak ditemukan — WakilKita" };
  const role = candidate.currentOffice?.title ?? candidate.election.name;
  return {
    title: `${candidate.name} — ${role} | WakilKita`,
    description: `Profil ${candidate.name} (${candidate.party.shortName}): jabatan, rekam jejak, dan sumber publik.`,
  };
}

export default async function CandidateDetailPage({ params }: Props) {
  const { slug } = await params;
  const [candidate, { parties }, { candidates }] = await Promise.all([
    fetchCandidateBySlug(slug),
    fetchAllParties(),
    fetchAllCandidatesSummary(),
  ]);
  if (!candidate) notFound();

  const party =
    parties.find((p) => p.id === candidate.party.id) ??
    parties.find((p) => p.shortName.toLowerCase() === candidate.party.shortName.toLowerCase());
  const partyHref = party ? `/partai/${party.slug}` : "/partai";

  // Pejabat lain dari provinsi yang sama: utamakan wilayah yang sama, lalu jabatan yang sama
  const province = candidate.currentOffice?.province ?? candidate.constituency.province;
  const region = candidate.currentOffice?.region ?? candidate.constituency.name;
  const related = candidates
    .filter((c) => c.id !== candidate.id && (c.currentOffice?.province ?? c.constituency.province) === province)
    .map((c) => ({
      c,
      score:
        ((c.currentOffice?.region ?? c.constituency.name) === region ? 2 : 0) +
        (c.currentOffice?.kind === candidate.currentOffice?.kind ? 1 : 0) +
        (c.currentOffice?.kind === "gubernur" ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((r) => r.c);

  return (
    <div className="pb-16">
      <CandidateProfile candidate={candidate} partyHref={partyHref} />

      {related.length > 0 && (
        <Container className="space-y-8 border-t border-line pt-12">
          <SectionHeading
            eyebrow="Di wilayah yang sama"
            title={`Pejabat lain di ${province}`}
            action={<ArrowLink href={`/kandidat?provinsi=${encodeURIComponent(province)}`}>Lihat semua</ArrowLink>}
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {related.map((c) => (
              <CandidateCard key={c.id} candidate={c} />
            ))}
          </div>
        </Container>
      )}
    </div>
  );
}

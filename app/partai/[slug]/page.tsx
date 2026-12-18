export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { fetchAllCandidatesSummary, fetchPartyBySlug } from "@/lib/db/repository";
import { OFFICE_KIND_LABELS } from "@/lib/data/officials";
import type { OfficeKind } from "@/lib/types";
import { PartyProfile } from "@/components/partai/PartyProfile";
import { CandidateCard } from "@/components/candidate/CandidateCard";
import { ArrowLink, Container, SectionHeading } from "@/components/ui/kit";

type Props = { params: Promise<{ slug: string }> };

const KIND_ORDER: OfficeKind[] = ["gubernur", "wali_kota", "bupati", "anggota_dpr"];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const party = await fetchPartyBySlug(slug);
  return party
    ? { title: `${party.name} (${party.shortName}) — WakilKita`, description: party.description.slice(0, 160) }
    : { title: "Partai tidak ditemukan — WakilKita" };
}

export default async function PartyDetailPage({ params }: Props) {
  const { slug } = await params;
  const [party, { candidates }] = await Promise.all([
    fetchPartyBySlug(slug),
    fetchAllCandidatesSummary(),
  ]);
  if (!party) notFound();

  const cadres = candidates.filter((c) => c.party.shortName === party.shortName);
  const byKind = KIND_ORDER.map((kind) => ({
    kind,
    count: cadres.filter((c) => c.currentOffice?.kind === kind).length,
  })).filter((k) => k.count > 0);
  const featured = [...cadres]
    .sort((a, b) => {
      const ka = a.currentOffice ? KIND_ORDER.indexOf(a.currentOffice.kind) : 9;
      const kb = b.currentOffice ? KIND_ORDER.indexOf(b.currentOffice.kind) : 9;
      return ka - kb || Number(b.profileDepth !== "directory") - Number(a.profileDepth !== "directory");
    })
    .slice(0, 8);
  const directoryHref = `/kandidat?partai=${encodeURIComponent(party.shortName)}`;

  return (
    <div className="pb-16">
      <PartyProfile party={party} officials={cadres.length} />

      {cadres.length > 0 && (
        <Container className="space-y-8 border-t border-line pt-12">
          <SectionHeading
            eyebrow="Kader yang menjabat"
            title={`${cadres.length} pejabat dari ${party.shortName}`}
            description="Gubernur, wali kota, bupati, dan anggota DPR RI yang tercatat diusung atau berasal dari partai ini."
            action={<ArrowLink href={directoryHref}>Buka di direktori</ArrowLink>}
          />
          <div className="flex flex-wrap gap-2">
            {byKind.map((k) => (
              <Link
                key={k.kind}
                href={`${directoryHref}&jabatan=${k.kind}`}
                className="group inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-[13.5px] text-ink-soft transition-colors hover:border-ink hover:text-ink"
              >
                <span className="font-semibold text-ink tabular-nums">{k.count}</span>
                {OFFICE_KIND_LABELS[k.kind]}
                <ArrowUpRight className="h-3.5 w-3.5 text-ink-muted group-hover:text-sage" />
              </Link>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {featured.map((c) => (
              <CandidateCard key={c.id} candidate={c} />
            ))}
          </div>
        </Container>
      )}
    </div>
  );
}

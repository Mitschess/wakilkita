export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { fetchAllCandidatesSummary, fetchAllParties } from "@/lib/db/repository";
import { PartyExplorer } from "@/components/partai/PartyExplorer";
import { Container, PageHeader, StatRow } from "@/components/ui/kit";

export const metadata: Metadata = {
  title: "Partai politik — WakilKita",
  description: "Profil, kursi DPR, rekam jejak, dan kader yang menjabat dari partai-partai di DPR RI.",
};

export default async function PartyPage() {
  const [{ parties: rawParties }, { candidates }] = await Promise.all([
    fetchAllParties(),
    fetchAllCandidatesSummary(),
  ]);
  const parties = [...rawParties].sort((a, b) => b.dprSeats2024 - a.dprSeats2024);
  const totalSeats = parties.reduce((sum, p) => sum + p.dprSeats2024, 0);
  const officialCounts = candidates.reduce<Record<string, number>>((acc, c) => {
    acc[c.party.shortName] = (acc[c.party.shortName] ?? 0) + 1;
    return acc;
  }, {});
  const cadres = parties.reduce((sum, p) => sum + (officialCounts[p.shortName] ?? 0), 0);

  return (
    <div className="pb-24">
      <PageHeader
        crumbs={[{ label: "Beranda", href: "/" }, { label: "Partai" }]}
        eyebrow="Partai politik"
        title={
          <>
            {parties.length} partai di <em className="text-sage">Senayan</em>
          </>
        }
        description="Partai yang lolos ambang batas parlemen pada Pemilu 2024: kursi DPR, visi-misi, rekam jejak, dan kader yang kini menjabat."
        aside={
          <StatRow
            items={[
              { label: "Kursi DPR", value: totalSeats },
              { label: "Kader terdata", value: cadres.toLocaleString("id-ID") },
            ]}
          />
        }
      >
        {/* Komposisi kursi DPR 2024–2029 */}
        <div className="space-y-3">
          <p className="eyebrow text-ink-muted">Komposisi kursi DPR RI 2024–2029</p>
          <div className="flex h-4 overflow-hidden rounded-full bg-mist">
            {parties.map((p) => (
              <div
                key={p.id}
                title={`${p.shortName}: ${p.dprSeats2024} kursi`}
                className="h-full border-r-2 border-white last:border-r-0"
                style={{ width: `${(p.dprSeats2024 / totalSeats) * 100}%`, backgroundColor: p.color }}
              />
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-ink-soft">
            {parties.map((p) => (
              <li key={p.id} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                {p.shortName}
                <span className="font-mono text-[11px] text-ink-muted">{p.dprSeats2024}</span>
              </li>
            ))}
          </ul>
        </div>
      </PageHeader>

      <Container className="py-8">
        <PartyExplorer parties={parties} officialCounts={officialCounts} />
      </Container>
    </div>
  );
}

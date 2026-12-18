import { fetchElectionGuides } from "@/lib/db/repository";
import Pemilu101Client from "@/components/literacy/Pemilu101Client";
import type { GuideItem } from "@/lib/quiz";

export const dynamic = "force-dynamic";

export default async function Pemilu101Page() {
  let antiHoaxTips: GuideItem[] = [];
  let guidesError: string | undefined;

  try {
    const res = await fetchElectionGuides();
    antiHoaxTips = res.antiHoaxTips;
  } catch (err) {
    guidesError =
      err instanceof Error
        ? err.message
        : "Gagal memuat data Pemilu 101 dari Supabase.";
  }

  return <Pemilu101Client antiHoaxTips={antiHoaxTips} guidesError={guidesError} />;
}

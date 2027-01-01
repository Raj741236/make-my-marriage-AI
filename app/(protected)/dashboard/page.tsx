import { requireSession } from "@/modules/auth/page-session";
import { WeddingSummary } from "@/modules/wedding/components/wedding-summary";
import { redirect } from "next/navigation";

export const metadata = { title: "Dashboard | Make My Marriage" };
export default async function Dashboard() {
  const { membership } = await requireSession();
  if (!membership) redirect("/onboarding");
  return <WeddingSummary weddingId={membership.weddingId} dashboard />;
}

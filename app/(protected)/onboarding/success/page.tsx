import { WeddingSummary } from "@/modules/wedding/components/wedding-summary";
import { requireSession } from "@/modules/auth/page-session";
import { redirect } from "next/navigation";
export default async function Success() {
  const { membership } = await requireSession();
  if (!membership) redirect("/onboarding");
  return <WeddingSummary weddingId={membership.weddingId} />;
}

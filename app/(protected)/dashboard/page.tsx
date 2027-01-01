import { requireSession } from "@/modules/auth/page-session";
import { SessionRefresh } from "@/modules/auth/components/logout-button";
import { WeddingSummary } from "@/modules/wedding/components/wedding-summary";
import { redirect } from "next/navigation";

export const metadata = { title: "Dashboard | Make My Marriage" };
export default async function Dashboard() {
  const { membership, user, csrfToken } = await requireSession();
  if (!membership) redirect("/onboarding");
  return (
    <>
      <SessionRefresh csrfToken={csrfToken} membership={membership} />
      <WeddingSummary
        weddingId={membership.weddingId}
        dashboardUser={user.name}
      />
    </>
  );
}

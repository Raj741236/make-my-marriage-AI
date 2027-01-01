import { redirect } from "next/navigation";
import { requireSession } from "@/modules/auth/page-session";
import { SessionRefresh } from "@/modules/auth/components/logout-button";
import { TeamManagement } from "@/modules/team/components/team-management";

export const metadata = { title: "Team Members | Make My Marriage" };
export default async function TeamPage() {
  const { csrfToken, membership } = await requireSession();
  if (!membership) redirect("/onboarding");
  return (
    <>
      <SessionRefresh csrfToken={csrfToken} membership={membership} />
      <TeamManagement
        key={membership.weddingId}
        weddingId={membership.weddingId}
        admin={membership.role === "admin"}
        csrfToken={csrfToken}
      />
    </>
  );
}

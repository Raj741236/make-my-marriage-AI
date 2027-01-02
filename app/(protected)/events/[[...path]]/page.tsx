import { requireSession } from "@/modules/auth/page-session";
import { SessionRefresh } from "@/modules/auth/components/logout-button";
import { redirect } from "next/navigation";
import { EventWorkspace } from "@/modules/events/event-workspace";
export const metadata = { title: "Ceremonies & events | Make My Marriage" };
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { membership, csrfToken } = await requireSession();
  if (!membership) redirect("/onboarding");
  return (
    <>
      <SessionRefresh csrfToken={csrfToken} membership={membership} />
      <EventWorkspace
        csrfToken={csrfToken}
        weddingId={membership.weddingId}
        path={(await params).path ?? []}
      />
    </>
  );
}

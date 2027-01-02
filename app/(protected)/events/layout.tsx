import { requireSession } from "@/modules/auth/page-session";
import { SessionRefresh } from "@/modules/auth/components/logout-button";
import { redirect } from "next/navigation";
import { Preview } from "@/modules/events/preview";
export const metadata = { title: "Ceremonies & events | Make My Marriage" };
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { membership, csrfToken } = await requireSession();
  if (!membership) redirect("/onboarding");
  return (
    <>
      <SessionRefresh csrfToken={csrfToken} membership={membership} />
      <Preview key={membership.weddingId} weddingId={membership.weddingId}>
        {children}
      </Preview>
    </>
  );
}

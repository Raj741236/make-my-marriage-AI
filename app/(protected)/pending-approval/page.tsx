import { Approval } from "@/modules/team/components/approval";
import { requireSession } from "@/modules/auth/page-session";
import { SessionRefresh } from "@/modules/auth/components/logout-button";
export const metadata = { title: "Invitation status | Make My Marriage" };
export default async function ApprovalPage() {
  const { csrfToken, membership } = await requireSession();
  return (
    <main className="px-page py-12">
      <SessionRefresh csrfToken={csrfToken} membership={membership} />
      <section className="mx-auto max-w-lg rounded-2xl bg-card p-6 text-center shadow-ambient sm:p-10">
        <Approval />
      </section>
    </main>
  );
}

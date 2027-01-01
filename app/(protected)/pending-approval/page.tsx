import { Approval } from "@/modules/team/components/approval";
export const metadata = { title: "Invitation status | Make My Marriage" };
export default function ApprovalPage() {
  return (
    <main className="px-page py-12">
      <section className="mx-auto max-w-lg rounded-2xl bg-card p-6 text-center shadow-ambient sm:p-10">
        <Approval />
      </section>
    </main>
  );
}

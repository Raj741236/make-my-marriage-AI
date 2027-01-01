import { requireSession } from "@/modules/auth/page-session";
import { redirect } from "next/navigation";
import { connectDatabase } from "@/lib/db";
import { recipientStatus } from "@/modules/team/services/recipient";
import { WeddingDraft } from "@/modules/wedding/components/wedding-form";
export default async function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, membership } = await requireSession();
  if (
    !membership &&
    (await recipientStatus(await connectDatabase(), user.id)).state ===
      "pending_approval"
  )
    redirect("/pending-approval");
  return <WeddingDraft key={user.id}>{children}</WeddingDraft>;
}

import { requireSession } from "@/modules/auth/page-session";
import { WeddingDraft } from "@/modules/wedding/components/wedding-form";
export default async function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = await requireSession();
  return <WeddingDraft key={user.id}>{children}</WeddingDraft>;
}

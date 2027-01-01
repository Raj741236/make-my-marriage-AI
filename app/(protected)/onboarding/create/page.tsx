import { WeddingForm } from "@/modules/wedding/components/wedding-form";
import { requireSession } from "@/modules/auth/page-session";
import { redirect } from "next/navigation";
export default async function Create() {
  const session = await requireSession();
  if (session.membership) redirect("/dashboard");
  return <WeddingForm key={session.user.id} csrfToken={session.csrfToken} />;
}

import { Welcome } from "@/modules/wedding/components/welcome";
import { requireSession } from "@/modules/auth/page-session";
import { redirect } from "next/navigation";
export default async function Onboarding() {
  if ((await requireSession()).membership) redirect("/dashboard");
  return <Welcome />;
}

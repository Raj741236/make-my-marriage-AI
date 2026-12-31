import { redirect } from "next/navigation";
import { pageSession } from "@/modules/auth/page-session";
import { RegisterForm } from "@/modules/auth/components/register-form";
export const metadata = { title: "Create your account | Make My Marriage" };
export default async function RegisterPage() {
  if (await pageSession()) redirect("/");
  return <RegisterForm />;
}

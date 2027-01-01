import { redirect } from "next/navigation";
import { pageSession } from "@/modules/auth/page-session";
import { LoginForm } from "@/modules/auth/components/login-form";

export const metadata = { title: "Log in | Make My Marriage" };

export default async function LoginPage() {
  const session = await pageSession();
  if (session) redirect(session.membership ? "/dashboard" : "/onboarding");
  return (
    <>
      <h1 className="type-headline-md lg:text-4xl lg:leading-[2.75rem]">
        Welcome back.
      </h1>
      <p className="mt-2 text-muted-foreground">
        Log in to your wedding workspace.
      </p>
      <LoginForm />
    </>
  );
}

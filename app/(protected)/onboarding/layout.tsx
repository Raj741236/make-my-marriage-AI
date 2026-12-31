import { redirect } from "next/navigation";
import { Logo } from "@/components/branding/logo";
import { pageSession } from "@/modules/auth/page-session";
import {
  LogoutButton,
  SessionRefresh,
} from "@/modules/auth/components/logout-button";
import { WeddingDraft } from "@/modules/wedding/components/wedding-form";

export const metadata = { title: "Plan your wedding | Make My Marriage" };

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await pageSession();
  if (!session) redirect("/login");
  const { user, csrfToken } = session;
  return (
    <>
      <SessionRefresh csrfToken={csrfToken} />
      <header className="flex flex-wrap items-center justify-between gap-2 min-h-16 border-b border-border/60 bg-card px-4 sm:px-10 py-2">
        <Logo />
        <div className="flex items-center gap-3 type-label-lg">
          <span
            aria-hidden
            className="hidden min-[375px]:grid place-items-center size-8 rounded-full bg-accent/50 text-primary"
          >
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="hidden sm:block max-w-48 truncate">{user.name}</span>
          <LogoutButton csrfToken={csrfToken} />
        </div>
      </header>
      <WeddingDraft key={user.id}>{children}</WeddingDraft>
    </>
  );
}

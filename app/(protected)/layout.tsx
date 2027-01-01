import { Logo } from "@/components/branding/logo";
import { requireSession } from "@/modules/auth/page-session";
import {
  LogoutButton,
  SessionRefresh,
} from "@/modules/auth/components/logout-button";

export const metadata = { title: "Plan your wedding | Make My Marriage" };

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  const { user, csrfToken } = session;
  return (
    <>
      <SessionRefresh csrfToken={csrfToken} />
      <header className="border-b border-border/60 bg-card">
        <div className="mx-auto max-w-content flex flex-wrap items-center justify-between gap-2 min-h-16 px-page py-2">
          <Logo />
          <div className="flex items-center gap-3 type-label-lg">
            <span
              aria-hidden
              className="hidden min-[375px]:grid place-items-center size-8 rounded-full bg-accent/50 text-primary"
            >
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="hidden sm:block max-w-48 truncate">
              {user.name}
            </span>
            <LogoutButton csrfToken={csrfToken} compact />
          </div>
        </div>
      </header>
      {children}
    </>
  );
}

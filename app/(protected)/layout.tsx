import { Logo } from "@/components/branding/logo";
import { WorkspaceNavigation } from "@/modules/dashboard/components/workspace-navigation";
import { requireSession } from "@/modules/auth/page-session";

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
      <header className="border-b border-border/60 bg-card">
        <div className="mx-auto max-w-content flex flex-wrap items-center justify-between gap-2 min-h-16 px-page py-2">
          <Logo />
          <WorkspaceNavigation name={user.name} csrfToken={csrfToken} />
        </div>
      </header>
      {children}
    </>
  );
}

"use client";
import { usePathname } from "next/navigation";
import { CalendarDays, LayoutDashboard, Users, Menu, X } from "lucide-react";
import { useRef } from "react";
import { LogoutButton } from "@/modules/auth/components/logout-button";
import Link from "next/link";

export function WorkspaceNavigation({
  name,
  csrfToken,
}: {
  name: string;
  csrfToken: string;
}) {
  const path = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const workspace =
    path === "/dashboard" ||
    path === "/team" ||
    path === "/events" ||
    path.startsWith("/events/");
  const links = (
    [
      ["/dashboard", "Dashboard", LayoutDashboard],
      ["/events", "Events", CalendarDays],
      ["/team", "Team Members", Users],
    ] as const
  ).map(([href, label, Icon]) => (
    <Link
      key={href}
      href={href}
      onClick={() => drawer.current?.close()}
      prefetch={false}
      aria-current={
        path === href || path.startsWith(href + "/") ? "page" : undefined
      }
      className="nav-link flex items-center gap-1.5 min-h-11 border-b-2 border-transparent text-muted-foreground aria-[current]:border-primary-container aria-[current]:text-primary aria-[current]:font-semibold"
    >
      <Icon size={17} aria-hidden />
      {label}
    </Link>
  ));
  return (
    <>
      {workspace && (
        <nav
          aria-label="Wedding workspace"
          className="hidden md:flex gap-6 type-label-lg"
        >
          {links}
        </nav>
      )}
      <div className="flex items-center gap-2 type-label-lg">
        <span
          aria-hidden
          className="hidden min-[375px]:grid place-items-center size-8 rounded-full bg-accent/50 text-primary"
        >
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className="hidden lg:block max-w-48 truncate">{name}</span>
        <div className={workspace ? "hidden md:block" : ""}>
          <LogoutButton csrfToken={csrfToken} compact />
        </div>
        {workspace && (
          <>
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-haspopup="dialog"
              className="size-11 md:hidden grid place-items-center cursor-pointer text-primary"
              onClick={() => drawer.current?.showModal()}
            >
              <Menu aria-hidden />
            </button>
            <dialog
              ref={drawer}
              aria-label="Wedding workspace"
              className="ml-auto mr-0 h-dvh max-h-none w-72 max-w-[88vw] bg-card text-foreground backdrop:bg-foreground/40"
            >
              <div className="flex flex-col gap-6 p-5 min-h-full">
                <div className="flex justify-between items-center gap-3">
                  <span className="truncate">{name}</span>
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    className="grid place-items-center size-11 shrink-0 cursor-pointer"
                    onClick={() => drawer.current?.close()}
                  >
                    <X aria-hidden />
                  </button>
                </div>
                <nav className="grid gap-3" aria-label="Wedding workspace">
                  {links}
                </nav>
                <div className="mt-auto border-t border-border pt-3">
                  <LogoutButton csrfToken={csrfToken} />
                </div>
              </div>
            </dialog>
          </>
        )}
      </div>
    </>
  );
}

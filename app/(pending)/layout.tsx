import type { ReactNode } from "react";
import { Logo } from "@/components/branding/logo";
import { ActionLink } from "@/components/ui/action-link";
export const metadata = { robots: { index: false } };
export default function PendingLayout({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh grid place-items-center px-page text-center">
      <div className="space-y-6">
        <Logo />
        <h1 className="type-headline-lg text-tertiary">{children}</h1>
        <p className="text-muted-foreground">This page isn’t available yet.</p>
        <ActionLink href="/">Back to the homepage</ActionLink>
      </div>
    </main>
  );
}

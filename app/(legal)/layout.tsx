import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/branding/logo";

export const metadata = { robots: { index: false } };
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-page py-8">
      <header className="flex flex-wrap justify-between items-center gap-4">
        <Logo />
        <Link
          className="nav-link type-label-lg flex items-center gap-2"
          href="/"
        >
          <ArrowLeft size={16} />
          Back to home
        </Link>
      </header>
      <article className="my-12 space-y-5 leading-7 [&_h1]:type-headline-lg [&_h1]:text-tertiary [&_h2]:type-headline-sm [&_h2]:mt-8">
        <p className="inline-block rounded-lg bg-accent px-3 py-1 type-label-lg text-accent-foreground">
          Sample draft for design review
        </p>
        {children}
      </article>
      <Link
        href="/register"
        className="nav-link font-medium text-primary-container"
      >
        Go to registration
      </Link>
    </main>
  );
}

import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/branding/logo";

export const metadata = { robots: { index: false } };

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh lg:grid lg:grid-cols-[52%_48%]">
      <div className="flex flex-col min-h-dvh px-5 py-6 sm:px-10 sm:py-8 lg:px-12">
        <header className="flex items-center justify-between flex-wrap gap-3">
          <Logo />
          <Link
            href="/"
            aria-label="Back to home"
            className="nav-link inline-flex items-center gap-2 type-body-sm text-muted-foreground min-h-10"
          >
            <ArrowLeft size={17} />
            <span className="max-[374px]:sr-only">Back to home</span>
          </Link>
        </header>
        <div className="w-full max-w-[420px] mx-auto my-auto py-8">
          {children}
        </div>
      </div>
      <aside className="hidden lg:block sticky top-0 h-dvh bg-tertiary overflow-hidden text-tertiary-foreground">
        <Image
          fill
          alt=""
          src="/images/landing/ceremony.jpg"
          sizes="48vw"
          className="object-cover object-[51%_center]"
        />
        <div className="absolute inset-0 bg-linear-to-t from-tertiary via-tertiary/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12 xl:p-16">
          <p className="font-heading font-semibold text-4xl xl:text-[44px] leading-tight tracking-tight max-w-[16ch]">
            Your wedding, beautifully organized.
          </p>
          <p className="mt-4 type-body-lg">
            Every celebration. Every detail. Together in one place.
          </p>
        </div>
      </aside>
    </main>
  );
}

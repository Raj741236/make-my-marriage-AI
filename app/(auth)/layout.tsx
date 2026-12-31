import type { ReactNode } from "react";
import Link from "next/link";
import { getImageProps } from "next/image";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/branding/logo";
import { redirect } from "next/navigation";
import { pageSession } from "@/modules/auth/page-session";

export const metadata = { robots: { index: false } };

export default async function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (await pageSession()) redirect("/");
  const {
    props: { srcSet, sizes },
  } = getImageProps({
    src: "/images/landing/ceremony.jpg",
    alt: "",
    fill: true,
    sizes: "48vw",
  });
  return (
    <main className="min-h-dvh lg:grid lg:grid-cols-[52%_48%] [&_:is(a,input,button)]:scroll-my-2">
      <div className="flex flex-col min-h-dvh px-[min(1.25rem,20px)] py-6 sm:px-10 sm:py-8 lg:px-12 [overflow-wrap:anywhere]">
        <header className="flex items-center justify-between flex-wrap gap-3">
          <Logo />
          <Link
            href="/"
            tabIndex={0}
            aria-label="Back to home"
            className="nav-link inline-flex items-center justify-center gap-2 type-body-sm text-muted-foreground min-h-10 min-w-10"
          >
            <ArrowLeft size={17} />
            <span className="max-[374px]:sr-only">Back to home</span>
          </Link>
        </header>
        <div className="w-full max-w-[420px] mx-auto my-auto py-8">
          {children}
        </div>
      </div>
      <aside className="hidden lg:flex flex-col justify-end sticky top-0 self-start min-h-dvh bg-tertiary text-tertiary-foreground">
        {/* Only desktop layouts need the optimized photograph. */}
        <picture className="absolute inset-0">
          <source media="(min-width: 64rem)" srcSet={srcSet} sizes={sizes} />
          <img
            alt=""
            loading="eager"
            src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="
            className="size-full object-cover object-[51%_center]"
          />
        </picture>
        <div className="absolute inset-0 bg-linear-to-t from-tertiary via-tertiary/25 to-transparent" />
        <div className="relative isolate p-[min(3rem,5vw,6dvh)] xl:p-[min(4rem,5vw,7dvh)] [overflow-wrap:anywhere]">
          {/* Keep the heading legible even when enlarged text reaches the sky. */}
          <div className="absolute -z-10 inset-x-0 -top-1/2 bottom-0 bg-linear-to-b from-transparent via-tertiary/55 via-35% to-transparent" />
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

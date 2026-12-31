import { Header, Footer } from "@/modules/landing/navigation";
import { Hero } from "@/modules/landing/hero";
import { Sections } from "@/modules/landing/sections";
import { pageSession } from "@/modules/auth/page-session";
import { SessionRefresh } from "@/modules/auth/components/logout-button";

export const metadata = {
  title: "Make My Marriage — Your wedding, beautifully organized.",
  description:
    "Plan your Indian wedding together. Coordinate ceremonies, manage guest lists and RSVPs, and share memories with your family.",
};

export default async function Home() {
  const session = await pageSession();
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <SessionRefresh csrfToken={session?.csrfToken} />
      <Header
        account={
          session && { name: session.user.name, csrfToken: session.csrfToken }
        }
      />
      <main id="main">
        <Hero signedIn={!!session} />
        <Sections signedIn={!!session} />
      </main>
      <Footer signedIn={!!session} />
    </>
  );
}

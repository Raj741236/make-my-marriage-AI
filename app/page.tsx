import { Header, Footer } from "@/modules/landing/navigation";
import { Hero } from "@/modules/landing/hero";
import { Sections } from "@/modules/landing/sections";

export const metadata = {
  title: "Make My Marriage — Your wedding, beautifully organized.",
  description:
    "Plan your Indian wedding together. Coordinate ceremonies, manage guest lists and RSVPs, and share memories with your family.",
};

export default function Home() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <Header />
      <main id="main">
        <Hero />
        <Sections />
      </main>
      <Footer />
    </>
  );
}

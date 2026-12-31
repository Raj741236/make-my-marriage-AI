import Link from "next/link";
import { Logo } from "@/components/branding/logo";
import { Container } from "@/components/layout/container";
import { ActionLink } from "@/components/ui/action-link";
import { MobileMenu } from "./mobile-menu";
import { LogoutButton } from "@/modules/auth/components/logout-button";

const sections = [
  ["Features", "#features"],
  ["How it works", "#how-it-works"],
  ["FAQ", "#faq"],
];
function SectionLinks() {
  return sections.map(([name, url]) => (
    <a className="nav-link" key={url} href={url}>
      {name}
    </a>
  ));
}
type AccountProps = { account: { name: string; csrfToken: string } | null };
function AccountLinks({ account }: AccountProps) {
  if (account)
    return (
      <>
        <span className="max-w-32 truncate" title={account.name}>
          Hi, {account.name}
        </span>
        <LogoutButton csrfToken={account.csrfToken} />
      </>
    );
  return (
    <>
      <Link className="nav-link" href="/login">
        Log in
      </Link>
      <ActionLink href="/register" className="min-h-10 px-4 py-2">
        Create your wedding
      </ActionLink>
    </>
  );
}
export function Header({ account }: AccountProps) {
  return (
    <header className="sticky top-0 z-50 bg-background/95 shadow-sm backdrop-blur-md">
      <Container className="flex h-header items-center justify-between gap-4 type-label-lg">
        <Logo />
        <nav
          aria-label="Main"
          className="hidden md:flex gap-5 lg:gap-8 text-muted-foreground"
        >
          <SectionLinks />
        </nav>
        <div className="hidden md:flex items-center gap-5 lg:gap-8">
          <AccountLinks account={account} />
        </div>
        <MobileMenu>
          <SectionLinks />
          <AccountLinks account={account} />
        </MobileMenu>
      </Container>
    </header>
  );
}
export function Footer({ signedIn }: { signedIn: boolean }) {
  return (
    <footer className="border-t bg-muted py-10">
      <Container className="flex flex-col items-center text-center gap-8 xl:flex-row xl:text-left xl:justify-between">
        <div>
          <Logo />
          <p className="type-body-sm text-muted-foreground mt-1">
            Your wedding, beautifully organized.
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="type-label-lg flex flex-wrap justify-center gap-x-5 gap-y-4 text-muted-foreground"
        >
          <SectionLinks />
          {!signedIn && (
            <Link className="nav-link" href="/login">
              Log in
            </Link>
          )}
          <Link className="nav-link" href="/privacy">
            Privacy Policy
          </Link>
          <Link className="nav-link" href="/terms">
            Terms of Service
          </Link>
        </nav>
        <small className="text-muted-foreground">
          © {new Date().getFullYear()} Make My Marriage. All rights reserved.
        </small>
      </Container>
    </footer>
  );
}

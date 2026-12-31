import Image from "next/image";
import {
  CalendarDays,
  LayoutDashboard,
  MailCheck,
  Images,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { ActionLink } from "@/components/ui/action-link";
import { dashboard, events, vendors } from "./sample";

export function Hero({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="overflow-hidden pt-12 pb-16 md:pt-20 md:pb-28">
      <Container className="grid items-center gap-12 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-6">
          <h1 className="type-display-lg text-tertiary max-w-[14ch] lg:max-xl:text-[4.6vw] lg:max-xl:leading-[1.14]">
            Your wedding, beautifully organized.
          </h1>
          <p className="type-body-lg text-muted-foreground max-w-xl">
            Plan every celebration, manage your guests and coordinate with your
            family from one shared workspace.
          </p>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row lg:max-xl:[&_a]:px-3">
            {signedIn ? (
              <ActionLink href="/onboarding">Plan your wedding</ActionLink>
            ) : (
              <ActionLink href="/register">Create your wedding</ActionLink>
            )}
            <ActionLink variant="outline" href="#how-it-works">
              Explore how it works
            </ActionLink>
          </div>
          <p className="type-body-sm text-muted-foreground flex items-center gap-2">
            <ShieldCheck size={18} className="shrink-0 text-secondary" />
            One shared workspace for couples and their families.
          </p>
        </div>
        <div className="relative lg:col-span-7 min-w-0">
          <div className="absolute -inset-4 md:-inset-8 overflow-hidden rounded-xl">
            <Image
              src="/images/landing/ceremony.jpg"
              alt=""
              fill
              preload
              sizes="(min-width: 1024px) 740px, 100vw"
              className="object-cover opacity-35"
            />
            <div className="absolute inset-0 bg-linear-to-tr from-background via-background/80 to-background/30" />
          </div>
          <Dashboard />
        </div>
      </Container>
    </section>
  );
}
const sidebar = [
  ["Overview", LayoutDashboard],
  ["Events", CalendarDays],
  ["Guests & RSVP", Users],
  ["Vendors", Store],
  ["Gallery", Images],
] as const;
function Dashboard() {
  return (
    <figure
      aria-label="Example wedding dashboard for Aarav and Meera"
      className="relative rounded-xl border bg-card overflow-hidden shadow-ambient text-xs text-muted-foreground"
    >
      <div className="bg-muted border-b flex items-center justify-center py-2.5 relative">
        <div aria-hidden className="absolute left-4 hidden sm:flex gap-1.5">
          {[1, 2, 3].map((i) => (
            <span key={i} className="rounded-full size-2.5 bg-border" />
          ))}
        </div>
        <span className="bg-card border rounded px-3 py-1">
          app.makemymarriage.com/aarav-meera
        </span>
      </div>
      <div className="flex min-h-[380px]">
        <div className="hidden sm:flex w-[25%] flex-col gap-1 p-3 bg-background border-r">
          {sidebar.map(([name, Icon], i) => (
            <div
              key={name}
              className={
                "flex items-center gap-2 rounded-lg px-2 py-3 " +
                (i === 0 ? "bg-primary/10 text-primary font-medium" : "")
              }
            >
              <Icon size={15} className="shrink-0" />
              {name}
            </div>
          ))}
          <div className="mt-auto bg-card border rounded-lg p-3">
            Workspace
            <strong className="block mt-1 text-foreground">
              Aarav &amp; Meera
            </strong>
          </div>
        </div>
        <div className="min-w-0 flex-1 p-3 sm:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="type-title-md text-foreground">Aarav &amp; Meera</p>
              Udaipur · Nov 24–26
            </div>
            <span className="rounded-full bg-accent text-accent-foreground px-2.5 py-1 font-medium text-center">
              {dashboard.days} days to go
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Total guests", dashboard.totalGuests],
              ["Wedding events", events.length],
              ["Task completion", dashboard.progress + "%"],
            ].map(([name, value]) => (
              <div
                key={name}
                className="p-2 sm:p-3 rounded-lg border bg-muted flex flex-col gap-1"
              >
                {name}
                <strong className="mt-auto type-headline-sm text-foreground">
                  {value}
                </strong>
              </div>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-3 grow">
            <div className="rounded-lg border p-3">
              <p className="font-semibold text-foreground mb-3">
                Upcoming itinerary
              </p>
              {events.map(([title, date, time]) => (
                <div
                  key={title}
                  className="flex items-center justify-between gap-1 mt-2 lg:max-xl:flex-wrap"
                >
                  <span>{title}</span>
                  <span className="rounded bg-muted px-1 py-0.5 text-right">
                    {date} · {time}
                  </span>
                </div>
              ))}
            </div>
            <div className="grid gap-3">
              <div className="border rounded-lg p-3">
                <p className="flex items-center justify-between text-foreground font-semibold mb-2">
                  Vendor shortlist
                  <Store size={15} />
                </p>
                {vendors.length} vendors saved
              </div>
              <div className="border rounded-lg p-3">
                <p className="flex items-center justify-between text-foreground font-semibold mb-2">
                  RSVP status
                  <MailCheck size={15} />
                </p>
                {dashboard.confirmed} confirmed · {dashboard.pending} pending
                <div className="rounded-full h-1.5 mt-2 bg-muted">
                  <div
                    className="bg-primary-container rounded-full h-full"
                    style={{ width: dashboard.confirmedPercent + "%" }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}

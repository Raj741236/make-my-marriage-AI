import {
  CalendarDays,
  Camera,
  ChevronDown,
  ClipboardCheck,
  FolderX,
  Heart,
  Mail,
  MailOpen,
  Receipt,
  Store,
  Users,
  UsersRound,
  UserRoundX,
  type LucideIcon,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { ActionLink } from "@/components/ui/action-link";
import { Showcase } from "./showcase";

type Info = [LucideIcon, string, string];
const problems: Info[] = [
  [
    FolderX,
    "Scattered plans",
    "A date changes in the family chat, but the spreadsheet still shows the old plan.",
  ],
  [
    UserRoundX,
    "Complicated guest coordination",
    "Each family has its own list, and guests may be invited to different ceremonies.",
  ],
  [
    ClipboardCheck,
    "Too many details to track",
    "With several ceremonies to organize, it’s easy to lose track of who’s handling what.",
  ],
];
const features: Info[] = [
  [
    CalendarDays,
    "Plan your celebrations",
    "Set dates for Haldi, Mehendi, Sangeet and the reception. Give each ceremony its own schedule and tasks.",
  ],
  [
    Users,
    "Manage your guests",
    "Group guests by family, choose their ceremonies and track each RSVP in one place.",
  ],
  [
    Mail,
    "Invite with ease",
    "Share your wedding website and personalized invitations. Guests can reply without creating an account.",
  ],
  [
    Receipt,
    "Track your expenses",
    "Record expenses, attach receipts and see how much you’ve spent by category or ceremony.",
  ],
  [
    Store,
    "Discover wedding vendors",
    "Find venues, caterers, photographers and decorators near your wedding location. Save favorites with personal notes.",
  ],
  [
    Camera,
    "Preserve every memory",
    "Collect photos from guests and photographers in a private gallery for your celebration.",
  ],
];
const audience: Info[] = [
  [
    Heart,
    "For couples",
    "Make decisions together and see what’s left to do before each celebration.",
  ],
  [
    UsersRound,
    "For families",
    "Coordinate guest lists, divide responsibilities and keep ceremony schedules up to date.",
  ],
  [
    MailOpen,
    "For invited guests",
    "Open a personal invitation to see ceremony times, find the venue and RSVP.",
  ],
];
const steps = [
  [
    "Create your wedding",
    "Add your dates, locations and ceremonies to your wedding workspace.",
  ],
  [
    "Bring your family together",
    "Invite your partner and family members to help with planning.",
  ],
  [
    "Organize every detail",
    "Assign tasks, shortlist vendors, send invitations and follow up on replies.",
  ],
  [
    "Celebrate and preserve memories",
    "Enjoy your celebrations and collect photos in your private wedding gallery.",
  ],
];
const questions = [
  [
    "Can we manage multiple wedding ceremonies?",
    "Yes. Give each event its own schedule and guest list, from the Haldi and Mehendi to your reception. You can add your own family traditions, too.",
  ],
  [
    "Can my partner and family members collaborate?",
    "Yes. Invite your partner and family members to the shared workspace so you can divide tasks and follow each other’s progress.",
  ],
  [
    "Do guests need to create an account to RSVP?",
    "No. Guests can open their personal invitation link and respond to each ceremony they’re invited to.",
  ],
  [
    "Is a wedding website included?",
    "Yes. Customize your wedding website with photos, ceremony details and venue directions. Guests can RSVP through their invitation link.",
  ],
  [
    "How does expense tracking work?",
    "Record each expense in rupees, add a category and attach the receipt. View totals by category or event and export the records as a CSV file.",
  ],
  [
    "Who can access the photo gallery?",
    "The gallery is private. Invited guests can view the photos shared with them, and authorized photographers can upload through a separate link.",
  ],
  [
    "Can we discover and shortlist wedding vendors?",
    "Yes. Search by location and category, save your favorites and add notes. Contact vendors directly to discuss quotes and bookings.",
  ],
];
function Heading({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="max-w-2xl mb-8 md:mb-12 space-y-4">
      <h2 className="type-headline-lg">{title}</h2>
      {description && (
        <p className="type-body-lg text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
function Cards({
  items,
  twoColumnsOnTablet = false,
}: {
  items: Info[];
  twoColumnsOnTablet?: boolean;
}) {
  return (
    <div
      className={
        twoColumnsOnTablet
          ? "grid gap-gutter md:grid-cols-2 lg:grid-cols-3"
          : "grid gap-gutter md:grid-cols-3"
      }
    >
      {items.map(([Icon, title, description]) => (
        <article
          className="bg-card rounded-xl p-6 border shadow-ambient"
          key={title}
        >
          <div className="size-10 grid place-items-center bg-muted rounded-lg text-primary-container mb-4">
            <Icon size={22} strokeWidth={1.6} />
          </div>
          <h3 className="type-title-md mb-2">{title}</h3>
          <p className="text-muted-foreground">{description}</p>
        </article>
      ))}
    </div>
  );
}
export function Sections({ signedIn }: { signedIn: boolean }) {
  return (
    <>
      <section className="bg-muted py-14 md:py-section">
        <Container>
          <Heading
            title="Wedding planning shouldn’t feel overwhelming."
            description="From managing multiple ceremonies to coordinating hundreds of guests, Indian weddings involve countless details. Make My Marriage brings everything together."
          />
          <Cards items={problems} />
        </Container>
      </section>
      <section id="features" className="py-14 md:py-section">
        <Container>
          <Heading
            title="Everything you need to plan your wedding."
            description="One organized platform for every stage of your wedding journey."
          />
          <Cards items={features} twoColumnsOnTablet />
        </Container>
      </section>
      <section id="how-it-works" className="bg-muted py-14 md:py-section">
        <Container>
          <Heading title="From the first plan to the final celebration." />
          <ol className="relative grid gap-8 md:grid-cols-4 before:absolute before:bg-border before:left-6 before:top-6 before:bottom-6 before:w-px md:before:w-auto md:before:right-[12%] md:before:h-px">
            {steps.map(([title, text], i) => (
              <li key={title} className="relative flex gap-4 md:flex-col">
                <span
                  aria-hidden
                  className="size-12 shrink-0 rounded-full bg-primary-container text-primary-foreground grid place-items-center font-semibold"
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="type-title-md mb-2">{title}</h3>
                  <p className="text-muted-foreground type-body-sm">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </section>
      <section id="preview" className="py-14 md:py-section">
        <Container>
          <Heading title="See how beautifully everything comes together." />
          <Showcase />
        </Container>
      </section>
      <section className="bg-muted py-14 md:py-section">
        <Container>
          <Heading title="One wedding. Everyone connected." />
          <Cards items={audience} />
          <p className="text-center type-body-sm text-muted-foreground mt-7">
            Photographers get a separate, secure link to upload photos.
          </p>
        </Container>
      </section>
      <section id="faq" className="py-14 md:py-section">
        <Container className="max-w-3xl">
          <h2 className="type-headline-lg text-center mb-10">
            Everything you need to know.
          </h2>
          <div className="space-y-3">
            {questions.map(([question, answer]) => (
              <details
                key={question}
                className="group bg-card rounded-lg border"
              >
                <summary className="type-title-md flex items-center justify-between gap-3 px-5 py-4 cursor-pointer rounded-lg transition-colors hover:bg-muted hover:text-primary list-none [&::-webkit-details-marker]:hidden">
                  {question}
                  <ChevronDown
                    size={20}
                    className="shrink-0 text-primary motion-safe:transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="text-muted-foreground px-5 pb-5">{answer}</p>
              </details>
            ))}
          </div>
        </Container>
      </section>
      {!signedIn && (
        <section className="py-14 md:py-section text-center bg-tertiary text-tertiary-foreground">
          <Container className="max-w-4xl space-y-6">
            <h2 className="type-headline-lg">
              Focus on the celebration. We’ll help you organize the rest.
            </h2>
            <p className="type-body-lg text-background">
              Start planning your wedding together with one shared workspace for
              every detail.
            </p>
            <ActionLink variant="inverse" href="/register">
              Create your wedding
            </ActionLink>
          </Container>
        </section>
      )}
    </>
  );
}

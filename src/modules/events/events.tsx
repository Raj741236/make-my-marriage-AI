"use client";
import { useContext, useState, useRef, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, CalendarHeart, Plus, Sparkles, X } from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";
import { Button } from "@/components/ui/button";
import { PreviewContext } from "./preview";
import { examples, timing, type Ceremony } from "./model";
import { EventForm, panel, secondary } from "./form";
import { Picker } from "./templates";
import { Views, Badge } from "./views";

type Action =
  | "Manage event"
  | "Reschedule"
  | "Cancel event"
  | "Delete event"
  | "Mark as completed";
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-labelledby="modal-title"
      className="m-auto max-h-[90dvh] w-xl max-w-[94vw] rounded-2xl bg-card p-5 sm:p-7 text-foreground backdrop:bg-foreground/40 space-y-4 wrap-anywhere"
    >
      <div className="flex justify-between items-center">
        <h2 id="modal-title" className="text-xl font-heading font-bold">
          {title}
        </h2>
        <button className={secondary} aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Events({ path }: { path: string[] }) {
  const { wedding, events, setEvents, now } = useContext(PreviewContext)!;
  const router = useRouter();
  const requested = useSearchParams().get("view");
  const view =
    requested === "calendar" || requested === "itinerary" ? requested : "list";
  const [modal, open] = useState<{ event: Ceremony; action: Action } | null>(
    null,
  );
  const writable = wedding.state !== "archived";
  const [id, mode] = path;
  const event = events.find((e) => e.id === id);
  const close = () => open(null);
  const home = () => router.push("/events");
  function save(e: Ceremony) {
    setEvents((previous) =>
      previous.some((item) => item.id === e.id)
        ? previous.map((item) => (item.id === e.id ? e : item))
        : [...previous, e],
    );
    close();
    if (!modal) router.push("/events/" + e.id);
  }
  function controls(e: Ceremony) {
    return (
      <div className="flex flex-wrap gap-x-6 gap-y-2 items-center">
        {!e.closed && (
          <>
            <ActionLink href={"/events/" + e.id + "/edit"}>
              {e.draft ? "Finish scheduling" : "Edit event"}
            </ActionLink>
            {!e.draft && (
              <>
                {(
                  ["Reschedule", "Mark as completed", "Cancel event"] as const
                ).map((action) => (
                  <button
                    key={action}
                    className={secondary}
                    onClick={() => open({ event: e, action })}
                  >
                    {action}
                  </button>
                ))}
              </>
            )}
          </>
        )}
        <button
          className={secondary + " text-destructive"}
          onClick={() => open({ event: e, action: "Delete event" })}
        >
          Delete event
        </button>
      </div>
    );
  }
  function dialog({ event: e, action }: { event: Ceremony; action: Action }) {
    return (
      <Modal key={action} title={action} close={close}>
        <strong className="block">{e.name}</strong>
        {action === "Manage event" ? (
          <>
            <Link className={secondary + " block"} href={"/events/" + e.id}>
              View details
            </Link>
            {controls(e)}
          </>
        ) : action === "Reschedule" ? (
          <EventForm event={e} reschedule back={close} save={save} />
        ) : (
          <>
            <p>
              {action === "Delete event"
                ? "This permanently removes the event from this preview. You can’t undo this action."
                : action === "Cancel event"
                  ? "The event will remain in your list as canceled and leave the itinerary and calendar."
                  : "This event will move to Past and completed events."}
            </p>
            <div className="flex flex-wrap gap-4">
              <button className={secondary} onClick={close}>
                Go back
              </button>
              <Button
                onClick={() => {
                  if (action === "Delete event") {
                    setEvents(events.filter((item) => item.id !== e.id));
                    close();
                    if (id) router.replace("/events");
                  } else
                    save({
                      ...e,
                      closed:
                        action === "Cancel event" ? "Canceled" : "Completed",
                    });
                }}
              >
                {action}
              </Button>
            </div>
          </>
        )}
      </Modal>
    );
  }
  const back = (
    <Link
      className="inline-flex items-center gap-2 mb-5 text-primary font-semibold"
      href="/events"
    >
      <ArrowLeft size={18} />
      Back to events
    </Link>
  );
  const add = (
    <div className="flex flex-wrap gap-3">
      <ActionLink className="gap-2" href="/events/templates" variant="outline">
        <Sparkles size={18} />
        Use a template
      </ActionLink>
      <ActionLink className="gap-2" href="/events/new">
        <Plus size={18} />
        Add event
      </ActionLink>
    </div>
  );
  if (!id)
    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <h1 className="type-headline-lg">Ceremonies &amp; events</h1>
            <p className="mt-2 text-muted-foreground">
              Plan every celebration, from your first ceremony to your wedding
              reception.
            </p>
          </div>
          {writable && events.length > 0 && add}
        </div>
        {!events.length ? (
          <section
            className={
              panel + " flex flex-col items-center text-center py-14 md:py-24"
            }
          >
            <div className="rounded-full p-6 bg-accent/30 text-primary">
              <CalendarHeart size={44} />
            </div>
            <h2 className="type-headline-md">
              {writable
                ? "Let’s plan your wedding ceremonies"
                : "No preview events"}
            </h2>
            {writable && (
              <>
                <p className="max-w-lg text-muted-foreground">
                  Choose suggested ceremonies based on your traditions or create
                  a celebration from scratch.
                </p>
                <div className="[&>div]:justify-center">{add}</div>
              </>
            )}
            <button
              className={secondary}
              onClick={() => setEvents(examples(wedding.weddingDate))}
            >
              Explore sample events
            </button>
          </section>
        ) : (
          <Views
            events={events}
            now={now}
            view={view}
            actions={
              writable
                ? (e) => open({ event: e, action: "Manage event" })
                : undefined
            }
          />
        )}
        {modal && dialog(modal)}
      </div>
    );
  if (writable && path.length === 1 && id === "templates")
    return (
      <>
        {back}
        <Picker
          initial={wedding.traditionCode}
          events={events}
          add={(items) => {
            setEvents([...events, ...items]);
            home();
          }}
        />
      </>
    );
  if (
    writable &&
    ((id === "new" && path.length === 1) ||
      (event && !event.closed && mode === "edit" && path.length === 2))
  )
    return (
      <div className="mx-auto max-w-3xl">
        {back}
        <h1 className="type-headline-lg mb-6">
          {event ? "Edit event" : "Create event"}
        </h1>
        <EventForm
          key={id}
          event={event}
          save={save}
          back={() => router.push(event ? "/events/" + id : "/events")}
        />
      </div>
    );
  if (!event || path.length !== 1)
    return (
      <>
        {back}
        <h1 className="type-headline-md">Event unavailable in this preview</h1>
      </>
    );
  return (
    <div className="max-w-4xl mx-auto">
      {back}
      <article className={panel}>
        {event.banner && (
          <Image
            unoptimized
            alt=""
            src={event.banner}
            width={900}
            height={320}
            className="w-full object-cover h-48 sm:h-72 rounded-xl"
          />
        )}
        <Badge event={event} now={now} />
        <h1 className="type-headline-lg">{event.name}</h1>
        <p className="whitespace-pre-wrap">{event.description}</p>
        <dl className="grid sm:grid-cols-2 gap-6 py-5 border-y border-border">
          <div>
            <dt className="font-bold text-primary">Date &amp; time</dt>
            <dd>{timing(event)}</dd>
          </div>
          <div>
            <dt className="font-bold text-primary">Venue</dt>
            <dd>
              {event.venue || "Venue not added"}
              <p>{event.address}</p>
              {event.map && (
                <a
                  href={event.map}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={secondary}
                >
                  Open in Maps ↗
                </a>
              )}
            </dd>
          </div>
          {event.dress && (
            <div>
              <dt className="font-bold text-primary">Dress code</dt>
              <dd>{event.dress}</dd>
            </div>
          )}
          {event.deadline && (
            <div>
              <dt className="font-bold text-primary">RSVP deadline</dt>
              <dd>{event.deadline.replace("T", " ")} IST</dd>
            </div>
          )}
        </dl>
        {writable && controls(event)}
      </article>
      {modal && dialog(modal)}
    </div>
  );
}

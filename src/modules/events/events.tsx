"use client";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, CalendarHeart, Plus, Sparkles, X } from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";
import { Button } from "@/components/ui/button";
import type { Snapshot, Filters } from "./event-workspace";
import type { EventError, Mutation } from "./api/events";
import { address, mapsUrl, venueLabel } from "./event-mappers";
import { timing, type Fields, type Ceremony } from "./model";
import { EventForm, panel, secondary } from "./form";
import { Picker } from "./templates";
import { Views, ViewTabs } from "./views";
import { Badge } from "./event-cards";
import { useScheduleRoute } from "./schedule";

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
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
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
export function Events({
  data,
  now,
  path,
  view,
  unavailable,
  filters,
  setFilters,
  submit,
  pending,
  error,
  clearError,
}: {
  data: Snapshot;
  now: number;
  path: string[];
  view: string;
  unavailable?: string;
  filters: Filters;
  setFilters: (filters: Filters) => void;
  submit: (action: Mutation) => Promise<boolean>;
  pending: boolean;
  error?: EventError;
  clearError: () => void;
}) {
  const { events, wedding, event, templates } = data;
  const router = useRouter();
  const { suffix } = useScheduleRoute();
  const [modal, open] = useState<{ event: Ceremony; action: Action } | null>(
    null,
  );
  const writable = wedding.state !== "archived";
  const [id, mode] = path;
  const close = () => {
    if (!pending) {
      clearError();
      open(null);
    }
  };
  const feedback = error && (
    <div className="space-y-2" role="alert">
      <p className="text-destructive">{error.message}</p>
      {error.code === "EVENT_CONFLICT" && (
        <button
          type="button"
          className={secondary}
          onClick={() => location.reload()}
        >
          Discard edits and reload
        </button>
      )}
      {error.code === "CHECK_CREATION" && (
        <div className="flex flex-wrap gap-4">
          <Link href="/events" target="_blank" className={secondary}>
            Review saved events in a new tab ↗
          </Link>
          <button type="button" className={secondary} onClick={clearError}>
            I checked, enable saving
          </button>
        </div>
      )}
    </div>
  );
  async function save(fields: Fields, previous?: Ceremony) {
    if (await submit({ kind: "save", fields, previous })) open(null);
  }
  function controls(e: Ceremony) {
    return (
      <div className="flex flex-wrap gap-x-6 gap-y-2 items-center">
        {!e.closed && (
          <>
            <ActionLink href={"/events/" + e.id + "/edit" + suffix}>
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
            <Link
              className={secondary + " block"}
              href={"/events/" + e.id + suffix}
            >
              View details
            </Link>
            {controls(e)}
          </>
        ) : action === "Reschedule" ? (
          <EventForm
            pending={pending}
            feedback={feedback}
            event={e}
            reschedule
            back={close}
            save={save}
          />
        ) : (
          <>
            <p>
              {action === "Delete event"
                ? "This permanently removes the event from your wedding. You can’t undo this action."
                : action === "Cancel event"
                  ? "The event will remain in your list as canceled and leave the itinerary and calendar."
                  : "This event will move to Past and completed events."}
            </p>
            {feedback}
            <div className="flex flex-wrap gap-4">
              <button className={secondary} onClick={close}>
                Go back
              </button>
              <Button
                disabled={pending}
                onClick={async () => {
                  const kind =
                    action === "Delete event"
                      ? "delete"
                      : action === "Cancel event"
                        ? "cancel"
                        : "complete";
                  if (await submit({ kind, event: e })) open(null);
                }}
              >
                {pending ? "Saving…" : action}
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
      href={"/events" + suffix}
    >
      <ArrowLeft size={18} />
      Back to events
    </Link>
  );
  const add = (
    <div className="flex flex-wrap gap-3">
      <ActionLink
        className="gap-2"
        href={"/events/templates" + suffix}
        variant="outline"
      >
        <Sparkles size={18} />
        Use a template
      </ActionLink>
      <ActionLink className="gap-2" href={"/events/new" + suffix}>
        <Plus size={18} />
        Add event
      </ActionLink>
    </div>
  );
  const filtered =
    view !== "list" ||
    !!(
      filters.query ||
      filters.filter ||
      filters.range ||
      filters.sort !== "Date"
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
          {writable && (events.length > 0 || filtered) && add}
        </div>
        {!events.length && !filtered && !modal ? (
          <>
            <ViewTabs count={0} />
            <section
              className={
                panel + " flex flex-col items-center text-center py-14 md:py-24"
              }
            >
              <div className="rounded-full p-6 bg-accent/30 text-primary">
                <CalendarHeart size={44} />
              </div>
              <h2 className="type-headline-md">
                {writable ? "Let’s plan your wedding ceremonies" : "No events"}
              </h2>
              {writable && (
                <>
                  <p className="max-w-lg text-muted-foreground">
                    Choose suggested ceremonies based on your traditions or
                    create a celebration from scratch.
                  </p>
                  <div className="[&>div]:justify-center">{add}</div>
                </>
              )}
            </section>
          </>
        ) : (
          <Views
            unavailable={unavailable}
            filters={filters}
            setFilters={setFilters}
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
        {modal && writable && dialog(modal)}
      </div>
    );
  if (writable && path.length === 1 && id === "templates")
    return (
      <>
        {back}
        <Picker
          initial={wedding.traditionCode}
          events={events}
          key={templates.map((t) => t.id).join(",")}
          templates={templates}
          pending={pending}
          feedback={feedback}
          add={(selection) => void submit({ kind: "import", selection })}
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
          blocked={error?.code === "CHECK_CREATION"}
          pending={pending}
          feedback={feedback}
          event={event}
          save={save}
          back={() =>
            router.push((event ? "/events/" + id : "/events") + suffix)
          }
        />
      </div>
    );
  if (!event || path.length !== 1)
    return (
      <>
        {back}
        <h1 className="type-headline-md">
          Event unavailable or no longer editable
        </h1>
      </>
    );
  return (
    <div className="max-w-4xl mx-auto">
      {back}
      <article className={panel}>
        <Image
          loading="eager"
          alt=""
          src={
            event.source === "haldi"
              ? "/images/landing/haldi.jpg"
              : event.source === "reception"
                ? "/images/landing/reception.jpg"
                : "/images/landing/ceremony.jpg"
          }
          width={900}
          height={320}
          className="w-full object-cover h-48 sm:h-72 rounded-xl"
        />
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
              <p>{venueLabel(event)}</p>
              {event.venue && address(event) && <p>{address(event)}</p>}
              {mapsUrl(event) && (
                <a
                  href={mapsUrl(event)}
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
      {modal && writable && dialog(modal)}
    </div>
  );
}

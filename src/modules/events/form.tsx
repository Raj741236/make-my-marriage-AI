import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { blank, schema, timing, type Ceremony, type Fields } from "./model";
import { CalendarDays, MapPin, Flower2, Shirt } from "lucide-react";

export const panel =
  "rounded-2xl border border-border bg-card p-5 md:p-7 space-y-5";
export const control =
  "w-full min-w-0 max-w-full rounded-lg border border-input bg-card text-foreground px-3 py-3 font-normal text-base";
export const secondary =
  "text-primary font-semibold min-h-11 cursor-pointer hover:text-tertiary";
export function EventForm({
  event: current,
  pending,
  blocked,
  feedback,
  save,
  back,
  reschedule = false,
}: {
  event?: Ceremony;
  pending: boolean;
  blocked?: boolean;
  feedback: React.ReactNode;
  save: (fields: Fields, previous?: Ceremony) => void;
  back: () => void;
  reschedule?: boolean;
}) {
  // Keep the version and values the editor opened until an explicit reload.
  const [event] = useState(current);
  const {
    register,
    control: formControl,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: { ...(event ?? blank()), pinAction: "auto" },
  });
  const pinAction = useWatch({ control: formControl, name: "pinAction" });
  const [independentEnd, setIndependentEnd] = useState(
    Boolean(event?.endDate && event.endDate !== event.date),
  );
  function field(
    key: Exclude<keyof Fields, "draft">,
    label: string,
    type = "text",
  ) {
    const props = {
      className: control,
      id: key,
      "aria-invalid": !!errors[key],
      "aria-describedby": errors[key] ? key + "-error" : undefined,
      ...register(key, {
        onChange: (e) => {
          if (key === "endDate") setIndependentEnd(true);
          if (key === "date" && !independentEnd)
            setValue("endDate", e.target.value);
        },
      }),
    };
    return (
      <div className="min-w-0 grid content-start gap-2 text-sm font-semibold">
        <label htmlFor={key}>{label}</label>
        {type === "textarea" ? (
          <textarea {...props} rows={3} />
        ) : (
          <input type={type} {...props} />
        )}
        {errors[key] && (
          <span id={key + "-error"} role="alert" className="text-destructive">
            {errors[key]?.message}
          </span>
        )}
      </div>
    );
  }
  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        if (pending) {
          e.preventDefault();
          return;
        }
        const submitter = (e.nativeEvent as SubmitEvent).submitter;
        setValue("draft", submitter?.getAttribute("value") === "draft");
        void handleSubmit((data) => save(data, event))(e);
      }}
    >
      <fieldset disabled={pending} className="min-w-0 space-y-5">
        {!reschedule && (
          <section className={panel}>
            <h2 className="flex items-center gap-2 font-heading font-bold text-xl">
              <Flower2 className="text-primary" />
              Event information
            </h2>
            {field("name", "Event name")}
            {field("description", "Description", "textarea")}
            <p className="text-sm text-muted-foreground">
              Event banner uploads coming soon
            </p>
          </section>
        )}
        <section className={reschedule ? "space-y-4" : panel}>
          <h2 className="flex items-center gap-2 font-heading font-bold text-xl">
            <CalendarDays className="text-primary" />
            {reschedule ? "New schedule" : "Date & time"} · IST
          </h2>
          {reschedule && event && <p>Current schedule · {timing(event)}</p>}
          <div className="grid sm:grid-cols-2 gap-4">
            {field("date", "Start date", "date")}
            {field("start", "Start time", "time")}
            {field("endDate", "End date", "date")}
            {field("end", "End time", "time")}
          </div>
          {field("deadline", "RSVP deadline (optional)", "datetime-local")}
        </section>
        {!reschedule && (
          <>
            <section className={panel}>
              <h2 className="flex items-center gap-2 font-heading font-bold text-xl">
                <MapPin className="text-primary" />
                Venue information
              </h2>
              {field("venue", "Venue name")}
              {field("address", "Full address", "textarea")}
              {field("city", "City")}
              {field("state", "State")}
              {field("postalCode", "Postal code")}
              <label className="grid gap-2 text-sm font-semibold">
                Map pin
                <select className={control} {...register("pinAction")}>
                  <option value="auto">
                    {event?.mapCoordinates
                      ? "Keep unless venue changes"
                      : "Use venue details"}
                  </option>
                  {event?.mapCoordinates && (
                    <option value="clear">Remove saved pin</option>
                  )}
                  <option value="replace">Enter coordinates</option>
                </select>
              </label>
              {event?.mapCoordinates && (
                <p className="text-sm text-muted-foreground">
                  Saved pin: {event.mapCoordinates.latitude},{" "}
                  {event.mapCoordinates.longitude}.
                  {pinAction === "auto" &&
                    " Changing the venue name or address removes this pin. Maps will use the new venue details."}
                </p>
              )}
              {pinAction === "replace" && (
                <div className="grid sm:grid-cols-2 gap-4">
                  {field("latitude", "Latitude")}
                  {field("longitude", "Longitude")}
                </div>
              )}
            </section>
            <section className={panel}>
              <h2 className="flex items-center gap-2 font-heading font-bold text-xl">
                <Shirt className="text-primary" />
                Additional details
              </h2>
              {field("dress", "Dress code")}
            </section>
          </>
        )}
        {feedback}
        <div className="flex flex-wrap gap-4 items-center">
          <Button type="submit" disabled={blocked}>
            {pending
              ? "Saving…"
              : reschedule
                ? "Confirm reschedule"
                : event && !event.draft
                  ? "Save changes"
                  : "Schedule event"}
          </Button>
          {!reschedule && (!event || event.draft) && (
            <button
              type="submit"
              disabled={blocked}
              value="draft"
              className={secondary}
            >
              Save draft
            </button>
          )}
          <button type="button" onClick={back} className={secondary}>
            {reschedule ? "Keep schedule" : "Discard"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { blank, schema, timing, type Ceremony, type Fields } from "./model";
import { CalendarDays, MapPin, Flower2, Shirt } from "lucide-react";
import Image from "next/image";

export const panel =
  "rounded-2xl border border-border bg-card p-5 md:p-7 space-y-5";
export const control =
  "w-full min-w-0 max-w-full rounded-lg border border-input bg-card text-foreground px-3 py-3 font-normal text-base";
export const secondary =
  "text-primary font-semibold min-h-11 cursor-pointer hover:text-tertiary";
export function EventForm({
  event,
  save,
  back,
  reschedule = false,
}: {
  event?: Ceremony;
  save: (event: Ceremony) => void;
  back: () => void;
  reschedule?: boolean;
}) {
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: event ?? blank(),
  });
  const [banner, setBanner] = useState(event?.banner);
  const [imageError, setImageError] = useState("");
  const [independentEnd, setIndependentEnd] = useState(
    Boolean(event?.endDate && event.endDate !== event.date),
  );
  const activeRead = useRef<FileReader | null>(null);
  const [loading, setLoading] = useState(false);

  function cancelRead() {
    const reader = activeRead.current;
    activeRead.current = null;
    reader?.abort();
  }
  useEffect(() => cancelRead, []);

  function selectBanner(file: File) {
    cancelRead();
    setImageError("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5000000
    ) {
      setLoading(false);
      setImageError("Choose a JPEG, PNG or WebP up to 5 MB.");
      return;
    }
    const reader = new FileReader();
    activeRead.current = reader;
    setLoading(true);
    reader.onloadend = () => {
      if (activeRead.current !== reader) return;
      activeRead.current = null;
      setLoading(false);
      if (typeof reader.result === "string") setBanner(reader.result);
      else setImageError("Couldn’t read this image. Please choose it again.");
    };
    reader.readAsDataURL(file);
  }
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
        if (activeRead.current || loading) {
          e.preventDefault();
          return;
        }
        const submitter = (e.nativeEvent as SubmitEvent).submitter;
        setValue("draft", submitter?.getAttribute("value") === "draft");
        void handleSubmit((data) =>
          save({
            ...event,
            ...data,
            id: event?.id ?? crypto.randomUUID(),
            banner,
          }),
        )(e);
      }}
    >
      {!reschedule && (
        <section className={panel}>
          <h2 className="flex items-center gap-2 font-heading font-bold text-xl">
            <Flower2 className="text-primary" />
            Event information
          </h2>
          {field("name", "Event name")}
          {field("description", "Description", "textarea")}
          {banner && (
            <Image
              unoptimized
              width={760}
              height={260}
              className="w-full h-48 object-cover rounded-xl"
              src={banner}
              alt="Event banner preview"
            />
          )}
          <label className="block text-sm font-semibold">
            {banner ? "Replace banner" : "Event banner"} · JPEG, PNG or WebP up
            to 5 MB
            <input
              className="mt-2 block w-full border border-dashed border-input rounded-xl p-4 file:text-primary file:font-semibold file:mr-3"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = "";
                selectBanner(file);
              }}
            />
          </label>
          {loading && <p role="status">Reading banner…</p>}
          {imageError && <p role="alert">{imageError}</p>}
          {(banner || loading) && (
            <button
              type="button"
              className={secondary}
              onClick={() => {
                cancelRead();
                setLoading(false);
                setBanner(undefined);
                setImageError("");
              }}
            >
              Remove banner
            </button>
          )}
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
            {field("map", "Map link (HTTPS)", "url")}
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
      <div className="flex flex-wrap gap-4 items-center">
        <Button type="submit" disabled={loading}>
          {reschedule
            ? "Confirm reschedule"
            : event && !event.draft
              ? "Save changes"
              : "Schedule event"}
        </Button>
        {!reschedule && (!event || event.draft) && (
          <button
            type="submit"
            disabled={loading}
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
    </form>
  );
}

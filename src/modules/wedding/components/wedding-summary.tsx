"use client";
import Image from "next/image";
import { useFormContext } from "react-hook-form";
import { CalendarDays, MapPin, Heart, Flower2, ArrowLeft } from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";
import { weddingSchema, traditions, type Wedding } from "../schemas/wedding";
export function WeddingSummary() {
  const { getValues } = useFormContext<Wedding>();
  const preview = weddingSchema.safeParse(getValues());
  if (!preview.success)
    return (
      <main className="max-w-lg mx-auto text-center px-5 py-20 space-y-6">
        <h1 className="type-headline-md">Start your wedding preview</h1>
        <p>
          Preview details are kept only while you’re in onboarding. Enter your
          details to see your summary.
        </p>
        <ActionLink href="/onboarding/create">Enter wedding details</ActionLink>
      </main>
    );
  const { title, location, weddingDate, traditionCode } = preview.data;
  const day = new Date(weddingDate).toLocaleDateString("en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  return (
    <main className="max-w-2xl mx-auto px-5 py-10 sm:py-16 text-center">
      <p className="flex items-center gap-2 justify-center text-secondary type-label-lg">
        <Heart size={18} /> Wedding preview
      </p>
      <h1 className="type-headline-lg text-primary mt-3">
        Your wedding journey begins!
      </h1>
      <p className="mt-3 text-muted-foreground">
        Here’s a preview of your wedding space. Nothing has been saved.
      </p>
      <section className="my-8 rounded-xl overflow-hidden bg-card shadow-sm border border-border">
        <div className="relative h-44 sm:h-60">
          <Image
            src="/images/landing/reception.jpg"
            alt=""
            fill
            sizes="(min-width: 672px) 632px, 100vw"
            className="object-cover"
          />
        </div>
        <div className="p-6 sm:p-8">
          <p className="text-secondary type-label-md tracking-widest uppercase">
            Celebration overview
          </p>
          <h2 className="type-headline-md text-primary my-4 wrap-anywhere">
            {title}
          </h2>
          <div className="flex flex-wrap justify-center gap-4 type-body-sm text-muted-foreground">
            <time className="flex items-center gap-2" dateTime={weddingDate}>
              <CalendarDays size={16} />
              {day}
            </time>
            <span className="flex items-center gap-2 wrap-anywhere">
              <MapPin className="shrink-0" size={16} />
              {location.city}, {location.state}
            </span>
            <span className="flex items-center gap-2">
              <Flower2 size={16} />
              {traditions[traditionCode as keyof typeof traditions]}
            </span>
          </div>
        </div>
      </section>
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <ActionLink
          href="/onboarding/create"
          variant="outline"
          className="gap-2"
        >
          <ArrowLeft size={17} /> Edit details
        </ActionLink>
        <ActionLink href="/">Back to homepage</ActionLink>
      </div>
    </main>
  );
}

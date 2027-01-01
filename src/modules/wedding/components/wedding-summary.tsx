"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { readWedding, type SavedWedding } from "../api/wedding";
import { Button } from "@/components/ui/button";
import { redirectUnlessLoggingOut } from "@/modules/auth/components/logout-button";
import { CalendarDays, MapPin, Heart, Flower2 } from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";
import { traditions } from "../schemas/wedding";
export function WeddingSummary({
  weddingId,
  dashboard = false,
}: {
  weddingId: string;
  dashboard?: boolean;
}) {
  const [result, setResult] = useState<
    SavedWedding | "unavailable" | "error" | null
  >(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    readWedding(controller.signal)
      .then((saved) => {
        if (controller.signal.aborted) return;
        if (saved === "login") redirectUnlessLoggingOut("/login");
        else if (saved === "unavailable" || saved.id !== weddingId)
          setResult("unavailable");
        else setResult(saved);
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult("error");
      });
    return () => controller.abort();
  }, [weddingId, attempt]);
  if (!result)
    return (
      <main role="status" className="p-10 text-center">
        Loading your wedding…
      </main>
    );
  if (typeof result === "string" || result.id !== weddingId)
    return (
      <main className="max-w-lg mx-auto text-center px-5 py-20 space-y-6">
        <h1 className="type-headline-md">Wedding unavailable</h1>
        {result === "error" ? (
          <>
            <p role="alert">
              We couldn’t load your wedding details. Check your connection and
              try again.
            </p>
            <Button
              onClick={() => {
                setResult(null);
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>
          </>
        ) : (
          <p>This wedding isn’t available to your account right now.</p>
        )}
        <div>
          <ActionLink href="/" variant="outline">
            Back to homepage
          </ActionLink>
        </div>
      </main>
    );
  const { title, location, weddingDate, traditionCode } = result;
  const day = new Date(weddingDate).toLocaleDateString("en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  return (
    <main className="max-w-2xl mx-auto px-5 py-10 sm:py-16 text-center">
      <p className="flex items-center gap-2 justify-center text-secondary type-label-lg">
        <Heart size={18} />{" "}
        {dashboard ? "Wedding dashboard" : "Wedding space created"}
      </p>
      <h1 className="type-headline-lg text-primary mt-3">
        {dashboard
          ? "Your wedding at a glance"
          : "Your wedding journey begins!"}
      </h1>
      <p className="mt-3 text-muted-foreground">
        {dashboard
          ? result.state === "archived"
            ? "Archived · Read only"
            : result.state === "completed"
              ? "Wedding completed"
              : "Your wedding details"
          : "Your wedding space is ready. Let’s make every moment count."}
      </p>
      <section className="my-8 rounded-xl overflow-hidden bg-card shadow-sm border border-border">
        <div className="relative h-44 sm:h-60">
          <Image
            src="/images/landing/reception.jpg"
            loading="eager"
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
        {dashboard ? (
          <ActionLink href="/" variant="outline">
            Back to homepage
          </ActionLink>
        ) : (
          <ActionLink href="/dashboard">Go to dashboard</ActionLink>
        )}
      </div>
    </main>
  );
}

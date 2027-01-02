import { useEffect, useState } from "react";
import type { SavedWedding } from "@/modules/wedding/api/wedding";
import { daysUntilWedding } from "../utils/countdown";
import { WeddingOverview } from "./wedding-overview";
import { EventOverview } from "./event-overview";
import { useDashboard } from "../use-dashboard";

export function DashboardWelcome({
  wedding: initialWedding,
  name,
}: {
  wedding: SavedWedding;
  name: string;
}) {
  const dashboard = useDashboard(initialWedding.id);
  const wedding = { ...initialWedding, ...dashboard.data?.wedding };
  // Mounted only after the client has loaded the wedding.
  const [firstVisit] = useState(() => {
    try {
      return sessionStorage.getItem("welcomeWedding") === wedding.id;
    } catch {
      return false;
    }
  });
  const { weddingDate, timezone, state } = wedding;
  const [now, setNow] = useState(() => new Date());
  const days = daysUntilWedding(weddingDate, timezone, now);
  useEffect(() => {
    if (firstVisit) sessionStorage.removeItem("welcomeWedding");
    const update = () => setNow(new Date());
    const timer = window.setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, [firstVisit]);

  const upcoming = state === "active" && days > 0;
  if (dashboard.revoked) return null;
  return (
    <main className="mx-auto max-w-content px-page pt-6 pb-10 md:py-10 wrap-anywhere">
      <h1 className="type-headline-lg">
        {firstVisit ? "Welcome to your wedding dashboard" : "Welcome back"},{" "}
        {name}!
      </h1>
      <p className="mt-2 mb-6 md:mb-8 type-body-sm md:type-body-md text-muted-foreground">
        {firstVisit
          ? "Your wedding space is ready. Let’s make every moment count."
          : upcoming
            ? "Here’s a look at your upcoming celebration."
            : "Here are your wedding details."}
      </p>
      <WeddingOverview wedding={wedding} days={days} />
      <EventOverview {...dashboard} />
    </main>
  );
}

import { useEffect, useState } from "react";
import type { SavedWedding } from "@/modules/wedding/api/wedding";
import { daysUntilWedding } from "../utils/countdown";
import { WeddingOverview } from "./wedding-overview";
import { Rings } from "./wedding-countdown";

export function DashboardWelcome({
  wedding,
  name,
}: {
  wedding: SavedWedding;
  name: string;
}) {
  // Mounted only after the client has loaded the wedding.
  const [firstVisit] = useState(() => {
    try {
      return sessionStorage.getItem("welcomeWedding") === wedding.id;
    } catch {
      return false;
    }
  });
  const { weddingDate, timezone, state } = wedding;
  const [days, setDays] = useState(() =>
    daysUntilWedding(weddingDate, timezone),
  );
  useEffect(() => {
    if (firstVisit) sessionStorage.removeItem("welcomeWedding");
    const update = () => setDays(daysUntilWedding(weddingDate, timezone));
    const timer = window.setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, [firstVisit, weddingDate, timezone]);

  const upcoming = state === "active" && days > 0;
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
      {upcoming && (
        <div className="text-center mt-8 md:mt-14">
          <Rings className="mx-auto" />
          <p className="mt-3 type-title-md md:type-headline-sm">
            Every beautiful celebration starts with a plan.
          </p>
          <p className="mt-2 type-body-sm text-muted-foreground">
            Your wedding details are saved in one place.
          </p>
        </div>
      )}
    </main>
  );
}

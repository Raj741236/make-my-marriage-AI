"use client";
import {
  createContext,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { readWedding, type SavedWedding } from "@/modules/wedding/api/wedding";
import { redirectUnlessLoggingOut } from "@/modules/auth/components/logout-button";
import { Button } from "@/components/ui/button";
import type { Ceremony } from "./model";
export const PreviewContext = createContext<{
  wedding: SavedWedding;
  events: Ceremony[];
  setEvents: Dispatch<SetStateAction<Ceremony[]>>;
  now: number;
} | null>(null);
export function Preview({
  weddingId,
  children,
}: {
  weddingId: string;
  children: React.ReactNode;
}) {
  const [events, setEvents] = useState<Ceremony[]>([]);
  const [wedding, setWedding] = useState<SavedWedding | "error" | null>(null);
  const [attempt, retry] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const controller = new AbortController();
    readWedding(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data === "login") return redirectUnlessLoggingOut("/login");
        setWedding(
          data === "unavailable" || data.id !== weddingId ? "error" : data,
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setWedding("error");
      });
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [weddingId, attempt]);
  return (
    <main className="mx-auto max-w-content px-page py-8 md:py-12 wrap-anywhere">
      {!wedding ? (
        <p role="status">Loading wedding…</p>
      ) : wedding === "error" ? (
        <>
          <p role="alert">Couldn’t load your wedding.</p>
          <Button
            onClick={() => {
              setWedding(null);
              retry(attempt + 1);
            }}
          >
            Try again
          </Button>
        </>
      ) : (
        <PreviewContext.Provider value={{ wedding, events, setEvents, now }}>
          <p className="mb-6 text-sm text-muted-foreground">
            <strong className="text-primary">{wedding.title}</strong> ·{" "}
            {wedding.state === "archived"
              ? "Archived · Read only"
              : "Preview · Changes reset on refresh or when you leave Events."}
          </p>
          {children}
        </PreviewContext.Provider>
      )}
    </main>
  );
}

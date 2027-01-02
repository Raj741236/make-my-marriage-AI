import { useEffect, useState } from "react";
import { z } from "zod";
import { redirectUnlessLoggingOut } from "@/modules/auth/components/logout-button";

const count = z.int().nonnegative();
const preview = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/),
  name: z.string(),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
  venue: z.string().nullable(),
});
const summary = z.object({
  wedding: z.object({
    id: z.string(),
    title: z.string().min(1),
    weddingDate: z.iso.date(),
    timezone: z.literal("Asia/Kolkata"),
    state: z.enum(["active", "completed", "archived"]),
  }),
  asOf: z.iso.datetime(),
  nextChangeAt: z.iso.datetime().nullable(),
  events: z.object({
    total: count,
    upcoming: count,
    ongoing: count,
    completed: count,
    draft: count,
    past: count,
    canceled: count,
  }),
  ongoingEvents: z.array(preview),
  upcomingEvents: z.array(preview),
});
export type Summary = z.infer<typeof summary>;

export function useDashboard(weddingId: string) {
  const [data, setData] = useState<Summary>();
  const [failed, setFailed] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    let pending = false;
    async function load() {
      if (pending || signal.aborted) return;
      pending = true;
      clearTimeout(timer);
      setBusy(true);
      try {
        const response = await fetch("/api/v1/dashboard/summary", {
          headers: { "x-wedding-id": weddingId },
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
        });
        if (signal.aborted) return;
        if ([401, 403, 404].includes(response.status)) {
          setRevoked(true);
          controller.abort();
          redirectUnlessLoggingOut(
            response.status === 401 ? "/login" : "/onboarding",
          );
          return;
        }
        if (!response.ok) throw new Error();
        const result = summary.parse((await response.json()).data);
        if (signal.aborted) return;
        if (result.wedding.id !== weddingId) throw new Error();
        setData(result);
        setFailed(false);
        if (result.nextChangeAt) {
          const delay =
            Date.parse(result.nextChangeAt) - Date.parse(result.asOf);
          timer = window.setTimeout(load, Math.min(delay, 2147483647));
        }
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        pending = false;
        if (!signal.aborted) setBusy(false);
      }
    }
    const resume = () => {
      if (!document.hidden) void load();
    };
    void load();
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [weddingId, attempt]);
  return {
    data,
    busy,
    failed,
    revoked,
    refresh: () => setAttempt((n) => n + 1),
  };
}

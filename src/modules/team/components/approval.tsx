"use client";
import { useState, useEffect } from "react";
import { Clock3, CircleCheck, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionLink } from "@/components/ui/action-link";
import { redirectUnlessLoggingOut } from "@/modules/auth/components/logout-button";

type Status = {
  state: "approved" | "pending_approval" | "rejected" | "none";
  weddingTitle?: string;
};
export function Approval() {
  const [result, setResult] = useState<Status>();
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch("/api/v1/member-invites/me", {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        });
        if (response.status === 401) return redirectUnlessLoggingOut("/login");
        if (!response.ok) throw Error();
        const { data } = await response.json();
        if (!controller.signal.aborted) {
          setResult(data);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    function refresh() {
      setBusy(true);
      setAttempt((n) => n + 1);
    }
    void check();
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [attempt]);
  const approved = result?.state === "approved";
  const pending = result?.state === "pending_approval";
  const Icon = approved ? CircleCheck : pending ? Clock3 : Mail;
  return (
    <div className="space-y-5">
      <Icon aria-hidden size={44} className="mx-auto text-primary" />
      <div role="status" className="space-y-3">
        <h1 className="type-headline-md">
          {approved
            ? "You’re approved!"
            : pending
              ? "Waiting for approval"
              : result?.state === "rejected"
                ? "Request declined"
                : result
                  ? "No pending invitation"
                  : "Invitation status"}
        </h1>
        {result?.weddingTitle && (
          <p className="type-title-md wrap-anywhere">{result.weddingTitle}</p>
        )}
        {pending && (
          <p>
            A wedding administrator needs to approve your request before you can
            start planning.
          </p>
        )}
        {result?.state === "rejected" && (
          <p>Contact the wedding administrator if you need a new invitation.</p>
        )}
      </div>
      {failed && (
        <p role="alert">We couldn’t check your status. Please try again.</p>
      )}
      {approved ? (
        <ActionLink href="/dashboard" prefetch={false}>
          Go to dashboard
        </ActionLink>
      ) : pending || !result || failed ? (
        <Button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setAttempt((n) => n + 1);
          }}
        >
          {busy ? "Checking…" : "Check status"}
        </Button>
      ) : (
        <ActionLink href="/onboarding">Continue</ActionLink>
      )}
    </div>
  );
}

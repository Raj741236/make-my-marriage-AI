"use client";
import { useEffect, useState, useRef } from "react";
import { MailOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionLink } from "@/components/ui/action-link";
import { LogoutButton } from "@/modules/auth/components/logout-button";
import {
  takeInvitation,
  readInvitation,
  forgetInvitation,
} from "./invitation-context";

type Preview = {
  state:
    | "signedOut"
    | "ready"
    | "conflict"
    | "mismatch"
    | "used"
    | "pending_approval"
    | "approved"
    | "rejected";
  weddingTitle?: string;
  maskedEmail?: string;
  inviterName?: string;
  intendedRole?: "admin" | "manager";
  csrfToken?: string;
};
async function post(action: "preview" | "claim", token: string, csrf?: string) {
  return fetch("/api/v1/member-invites/" + action, {
    method: "POST",
    mode: "same-origin",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      "X-MMM-Request": "1",
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
    },
    body: JSON.stringify({ token }),
    signal: AbortSignal.timeout(20000),
  });
}
function finish(state: string) {
  forgetInvitation();
  window.location.replace(
    state === "approved" ? "/dashboard" : "/pending-approval",
  );
}
export function Invitation() {
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const current = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    async function load() {
      let token;
      try {
        token = takeInvitation();
      } catch {
        await Promise.resolve();
        if (active) {
          setError("Enable browser storage and reopen your invitation email.");
          setBusy(false);
        }
        return;
      }
      current.current = token;
      try {
        const response = token ? await post("preview", token) : null;
        const body = await response?.json();
        if (!active) return;
        if (body?.error?.code === "INVITE_DELIVERY_PENDING") {
          setError(
            "We’re confirming delivery. Check your invitation again in a few seconds.",
          );
          return;
        }
        if (!response || response.status === 410 || response.status === 422) {
          forgetInvitation();
          setError(
            body?.error?.code === "INVITE_EXPIRED"
              ? "Your invitation has expired. Ask for a new link."
              : "This link is unavailable. Open your latest invitation email or ask for a new link.",
          );
          return;
        }
        if (!response.ok) throw Error();
        const data: Preview = body.data;
        if (data.state === "approved" || data.state === "pending_approval")
          return finish(data.state);
        if (data.state === "rejected") forgetInvitation();
        setPreview(data);
      } catch {
        if (active)
          setError("We couldn’t check your invitation. Please try again.");
      } finally {
        if (active) setBusy(false);
      }
    }
    function reload() {
      window.location.reload();
    }
    window.addEventListener("hashchange", reload);
    void load();
    return () => {
      active = false;
      window.removeEventListener("hashchange", reload);
    };
  }, [attempt]);

  async function accept() {
    const token = current.current;
    if (!token || readInvitation() !== token || !preview?.csrfToken)
      return window.location.reload();
    setBusy(true);
    try {
      const response = await post("claim", token, preview.csrfToken);
      if (response.ok) {
        const { data } = await response.json();
        if (data.status === "approved" || data.status === "pending_approval")
          return finish(data.status);
      }
    } catch {
      /* The transaction may have committed. Check before offering another claim. */
    }
    setPreview(undefined);
    setError(
      "We couldn’t confirm acceptance. Check your invitation before trying again.",
    );
    setBusy(false);
  }
  const state = preview?.state;
  const signedOut = state === "signedOut" || state === "used";
  const partner = preview?.intendedRole === "admin";
  return (
    <div className="space-y-5">
      <MailOpen size={40} className="text-primary" aria-hidden />
      <h1 className="type-headline-md">
        {state === "mismatch"
          ? "Switch accounts"
          : state === "conflict"
            ? "You already have a wedding"
            : state === "rejected"
              ? "Request declined"
              : preview?.maskedEmail
                ? "You’re invited!"
                : "Wedding invitation"}
      </h1>
      {preview?.maskedEmail && (
        <div className="space-y-2 rounded-xl bg-accent/40 p-5 wrap-anywhere">
          <p>{preview.inviterName} invited you to help plan</p>
          <h2 className="type-title-md">{preview.weddingTitle}</h2>
          <p className="type-body-sm">
            {partner
              ? "Partner · Administrator"
              : "Family · Manager after approval"}
          </p>
          <p className="type-body-sm">{preview.maskedEmail}</p>
        </div>
      )}
      {busy && (
        <p role="status">
          {preview ? "Accepting invitation…" : "Checking invitation…"}
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {error && readInvitation() && (
        <Button
          onClick={() => {
            setBusy(true);
            setError("");
            setAttempt((n) => n + 1);
          }}
        >
          Check invitation
        </Button>
      )}
      {signedOut && (
        <div className="grid gap-3">
          <p>
            {state === "used"
              ? "This invitation has been used. Log in to check your status."
              : "Log in or create an account using the invited email address."}
          </p>
          <ActionLink href="/login">Log in</ActionLink>
          {state === "signedOut" && (
            <ActionLink variant="outline" href="/register">
              Create an account
            </ActionLink>
          )}
        </div>
      )}
      {state === "ready" && (
        <>
          <p>
            {partner
              ? "Accept to join as the second wedding administrator."
              : "Accept to request access. An administrator will need to approve you."}
          </p>
          <Button className="w-full" disabled={busy} onClick={accept}>
            Accept invitation
          </Button>
        </>
      )}
      {state === "mismatch" && preview?.csrfToken && (
        <>
          <p>Sign in with the account that received this invitation.</p>
          <LogoutButton csrfToken={preview.csrfToken} switchAccount />
        </>
      )}
      {state === "conflict" && (
        <p>
          This account already belongs to a wedding. You can only join one
          wedding at a time.
        </p>
      )}
      {state === "rejected" && (
        <p>Contact the wedding administrator for a new invitation.</p>
      )}
      {!busy && (
        <a
          className="nav-link inline-block py-2 text-primary"
          href={state === "conflict" ? "/dashboard" : "/"}
          onClick={forgetInvitation}
        >
          {state === "conflict"
            ? "Go to dashboard"
            : error || state === "rejected"
              ? "Back to homepage"
              : "Not now"}
        </a>
      )}
    </div>
  );
}

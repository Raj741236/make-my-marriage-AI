"use client";
import { useState, useEffect } from "react";
import { LogOut } from "lucide-react";

// Logout owns navigation until this document is replaced or logout fails.
let loggingOut = false;
let deferredPath: string | undefined;
export function redirectUnlessLoggingOut(path: string) {
  if (loggingOut) deferredPath = path;
  else window.location.replace(path);
}

type Membership = { weddingId: string; role: string } | null;

async function refreshIfChanged(csrfToken?: string, membership?: Membership) {
  const response = await fetch("/api/v1/auth/session", {
    cache: "no-store",
    mode: "same-origin",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401) return !!csrfToken;
  if (!response.ok) return false;
  const current = (await response.json())?.data;
  if (typeof current?.csrfToken !== "string" || !current.csrfToken)
    return false;
  if (current.csrfToken !== csrfToken) return true;
  // Public pages and logout only check the session. Null means a signed-in
  // user who had no membership when this protected page was rendered.
  return (
    membership !== undefined &&
    (current.membership?.weddingId !== membership?.weddingId ||
      current.membership?.role !== membership?.role)
  );
}

export function LogoutButton({
  csrfToken,
  compact = false,
  switchAccount = false,
}: {
  csrfToken: string;
  compact?: boolean;
  switchAccount?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  async function logout() {
    if (loggingOut) return;
    loggingOut = true;
    setPending(true);
    setError(false);
    try {
      const response = await fetch("/api/v1/auth/logout", {
        method: "POST",
        mode: "same-origin",
        redirect: "error",
        headers: { "X-MMM-Request": "1", "X-CSRF-Token": csrfToken },
        signal: AbortSignal.timeout(20000),
      });
      // A different tab may have signed in. Refresh the account before asking
      // the user to retry, without automatically logging out the new session.
      if (
        response.status === 204 ||
        response.status === 401 ||
        (response.status === 403 && (await refreshIfChanged(csrfToken)))
      ) {
        window.location.replace(
          switchAccount
            ? response.status === 403
              ? "/invite"
              : "/login"
            : "/",
        );
        return;
      }
      throw new Error();
    } catch {
      loggingOut = false;
      if (deferredPath) {
        window.location.replace(deferredPath);
        deferredPath = undefined;
      }
      setError(true);
      setPending(false);
    }
  }
  return (
    <div>
      {/* Keep focus inside the mobile menu while the request is pending. */}
      <button
        type="button"
        className={`nav-link cursor-pointer py-2 aria-disabled:cursor-wait ${compact ? "inline-flex min-h-11 min-w-11 items-center justify-center gap-2" : ""}`}
        aria-disabled={pending}
        onClick={logout}
      >
        {compact && <LogOut size={20} aria-hidden />}
        <span
          className={compact && !pending ? "sr-only sm:not-sr-only" : undefined}
        >
          {pending
            ? "Logging out…"
            : switchAccount
              ? "Switch account"
              : "Log out"}
        </span>
      </button>
      {error && (
        <p role="alert" className="text-destructive type-body-sm">
          Logout failed. Try again.
        </p>
      )}
    </div>
  );
}

// Use the page's membership because a shared layout can outlive an approval.
export function SessionRefresh({
  csrfToken,
  membership,
}: {
  csrfToken?: string;
  membership?: Membership;
}) {
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        if (loggingOut) return;
        if (
          (await refreshIfChanged(csrfToken, membership)) &&
          active &&
          !loggingOut
        )
          window.location.reload();
      } catch {
        /* A temporary outage does not imply logout. */
      }
    }
    function restored(event: PageTransitionEvent) {
      if (event.persisted) void refresh();
    }
    function visible() {
      if (document.visibilityState === "visible") void refresh();
    }
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", restored);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", restored);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [csrfToken, membership]);
  return null;
}

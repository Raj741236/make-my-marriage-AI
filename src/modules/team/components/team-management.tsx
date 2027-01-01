"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Heart, Users, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { redirectUnlessLoggingOut } from "@/modules/auth/components/logout-button";
import {
  checkDelivery,
  loadTeam,
  TeamError,
  updateTeam,
  type Action,
  type Details,
  type Team,
} from "../api/team";
import { TeamDialog } from "./team-dialog";
import { InvitationList, MemberList } from "./team-lists";

const outcomes = {
  approve: "Request approved. The new manager can now access this wedding.",
  reject: "Request rejected.",
  cancel: "Invitation canceled.",
  remove: "Member removed.",
  partner: "Invitation queued.",
  family: "Invitation queued.",
  resend: "Invitation queued.",
};
type Tab = "members" | "invitations" | "requests";
function openTab(tab: Tab) {
  const path = tab === "members" ? "/team" : "/team?tab=" + tab;
  if (path !== location.pathname + location.search)
    window.history.pushState(null, "", path);
}
export function TeamManagement({
  admin,
  csrfToken,
  weddingId,
}: {
  admin: boolean;
  csrfToken: string;
  weddingId: string;
}) {
  const selected = useSearchParams().get("tab");
  const tab =
    admin && (selected === "requests" || selected === "invitations")
      ? selected
      : "members";
  const [team, setTeam] = useState<Team>();
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<Action>();
  const [saving, setSaving] = useState(false);
  const reader = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const writing = useRef(false);
  const [operation, setOperation] = useState<string>();
  const load = useCallback(() => {
    reader.current?.abort();
    const controller = new AbortController();
    reader.current = controller;
    return loadTeam(
      weddingId,
      admin,
      AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        setTeam(data);
        setFailure("");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof TeamError && [401, 403, 404].includes(err.status)) {
          setDialog(undefined);
          setTeam(undefined);
          setOperation(undefined);
          setMessage("");
          setError("");
          setFailure("This team is no longer available to your account.");
          if (err.status === 401) redirectUnlessLoggingOut("/login");
          return;
        }
        // A failed background read must not unmount the form holding the draft.
        setFailure("We couldn’t load your team. Please check your connection.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
  }, [admin, weddingId]);

  const refresh = useCallback(() => {
    setLoading(true);
    return load();
  }, [load]);

  useEffect(() => {
    mounted.current = true;
    function revisit() {
      if (!writing.current) void refresh();
    }
    void load();
    window.addEventListener("focus", revisit);
    return () => {
      mounted.current = false;
      reader.current?.abort();
      window.removeEventListener("focus", revisit);
    };
  }, [load, refresh]);

  useEffect(() => {
    if (!operation) return;
    const controller = new AbortController();
    async function monitor(id: string) {
      let result;
      try {
        result = await checkDelivery(
          id,
          AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        );
      } catch {
        /* A lost receipt is not a failed send. */
      }
      if (controller.signal.aborted || location.pathname !== "/team") return;
      setMessage(
        result === "succeeded"
          ? "Email provider accepted the invitation."
          : result === "failed"
            ? "Delivery failed. Send a new invitation to try again."
            : result === "canceled"
              ? "Invitation canceled."
              : "Delivery hasn’t been confirmed. Check the invitation status before sending again.",
      );
      setOperation(undefined);
      if (!writing.current) void refresh();
    }
    void monitor(operation);
    return () => controller.abort();
  }, [operation, refresh]);

  async function submit(action: Action, details?: Details) {
    if (writing.current) return;
    const startUrl = location.href;
    const onTeam = () => mounted.current && location.pathname === "/team";
    writing.current = true;
    setSaving(true);
    setMessage("");
    setError("");
    setOperation(undefined);
    reader.current?.abort();
    let queued: string | undefined;
    try {
      const id = await updateTeam(action, csrfToken, details);
      if (!onTeam()) return;
      setDialog(undefined);
      setMessage(outcomes[action.type]);
      queued = id || undefined;
      if (location.href === startUrl) {
        if (id) openTab("invitations");
        if (action.type === "approve") openTab("members");
      }
    } catch (err) {
      if (!onTeam()) return;
      if (err instanceof TeamError && err.status === 401)
        return redirectUnlessLoggingOut("/login");
      if (
        !(err instanceof TeamError) ||
        [403, 404, 409, 410].includes(err.status)
      )
        setDialog(undefined);
      setError(
        err instanceof TeamError
          ? err.message
          : "We couldn’t confirm the change. Check the updated list before trying again.",
      );
    }
    await refresh();
    if (!onTeam()) return;
    writing.current = false;
    setOperation(queued);
    setSaving(false);
  }
  function act(action: Action) {
    setError("");
    setMessage("");
    if (action.type === "approve" || action.type === "resend")
      void submit(action);
    else setDialog(action);
  }

  if (!team)
    return (
      <main className="mx-auto max-w-content px-page py-10">
        <h1 className="type-headline-lg">Your wedding team</h1>
        {failure ? (
          <div className="mt-6 space-y-4">
            <p role="alert">{failure}</p>
            <Button disabled={loading} onClick={refresh}>
              Try again
            </Button>{" "}
            <a className="nav-link ml-4" href="/dashboard">
              Dashboard
            </a>
          </div>
        ) : (
          <div role="status" className="mt-6 space-y-4">
            <span className="sr-only">Loading team…</span>
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 bg-muted rounded-xl motion-safe:animate-pulse"
              />
            ))}
          </div>
        )}
      </main>
    );

  const { members, invitations, wedding } = team;
  const creator = members.some((m) => m.isCreator && m.isCurrentUser);
  const editable = admin && wedding.state !== "archived";
  const invited = invitations.filter((i) => i.status === "invited");
  const past = invitations.filter(
    (i) => i.status === "expired" || i.status === "canceled",
  );
  const requests = invitations.filter((i) => i.status === "pending_approval");
  const partner =
    editable &&
    creator &&
    !members.some((m) => m.role === "admin" && !m.isCreator) &&
    !invited.some((i) => i.intendedRole === "admin");
  const empty =
    partner && members.length === 1 && !invitations.length && tab === "members";
  const controls = { editable, busy: saving || loading, act };
  const familyButton = (
    <Button
      className="min-h-11"
      disabled={controls.busy}
      onClick={() => act({ type: "family" })}
    >
      <Plus size={18} aria-hidden />
      Invite family member
    </Button>
  );
  const roster = <MemberList members={members} {...controls} />;
  const retry = failure && (
    <div className="my-4 rounded-lg bg-muted px-4 py-3 type-body-sm">
      <p role="alert">
        We couldn’t refresh the team. The details shown may be out of date.
      </p>
      <button
        type="button"
        className="nav-link min-h-11 cursor-pointer font-semibold text-primary"
        disabled={loading || saving}
        onClick={refresh}
      >
        {loading ? "Refreshing…" : "Try again"}
      </button>
    </div>
  );
  return (
    <main className="mx-auto max-w-content px-page py-7 md:py-10 wrap-anywhere">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <div className="min-w-0">
          <p className="text-secondary type-label-lg mb-2">{wedding.title}</p>
          <h1 className="type-headline-lg md:text-[2.5rem] md:leading-12">
            Your wedding team
          </h1>
          <p className="text-muted-foreground mt-2">
            {empty
              ? "Bring your partner and family together to plan your special day."
              : editable
                ? "Manage the people helping you plan your wedding."
                : "Meet the people planning this wedding together."}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {editable && !empty && familyButton}
          <button
            className="nav-link grid place-items-center size-11 cursor-pointer"
            aria-label="Refresh team"
            title="Refresh team"
            disabled={controls.busy}
            onClick={refresh}
          >
            <RefreshCw
              aria-hidden
              size={18}
              className={loading ? "motion-safe:animate-spin" : ""}
            />
          </button>
        </div>
      </div>
      {admin && !empty ? (
        <nav
          aria-label="Team sections"
          className="mb-6 grid grid-cols-3 sm:flex sm:gap-8 border-b border-border"
        >
          {(
            [
              ["members", "Members", members.length],
              ["invitations", "Invitations", invited.length],
              ["requests", "Requests", requests.length],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              onClick={() => openTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className="nav-link min-h-12 cursor-pointer border-b-2 border-transparent text-muted-foreground aria-[current]:border-primary aria-[current]:text-primary aria-[current]:font-semibold type-body-sm max-sm:text-xs"
            >
              {label} ({count})
            </button>
          ))}
        </nav>
      ) : (
        !admin && (
          <p className="mb-5 inline-flex items-center gap-2 type-label-lg text-secondary">
            <Users size={18} aria-hidden />
            {members.length} approved collaborators
          </p>
        )
      )}
      {!dialog && retry}
      {message && (
        <p
          role="status"
          className="rounded-lg mb-5 bg-accent/30 text-primary px-4 py-3"
        >
          {message}
        </p>
      )}
      {error && !dialog && (
        <p role="alert" className="mb-5 text-destructive">
          {error}
        </p>
      )}
      {tab === "members" ? (
        <>
          {partner && (
            <section className="mb-8 flex flex-col md:flex-row md:items-center gap-5 justify-between rounded-xl bg-accent/25 border border-border/70 p-5 md:p-8">
              <div className="flex gap-4">
                <Heart
                  aria-hidden
                  className="shrink-0 size-11 rounded-full p-3 bg-card text-secondary"
                />
                <div>
                  <h2 className="type-title-md">Plan your wedding together</h2>
                  <p className="mt-1 text-muted-foreground">
                    Invite your partner to join as an admin and manage every
                    part of your wedding together.
                  </p>
                </div>
              </div>
              <Button
                className="shrink-0"
                disabled={controls.busy}
                onClick={() => act({ type: "partner" })}
              >
                Invite partner
              </Button>
            </section>
          )}
          {empty ? (
            <div className="grid lg:grid-cols-[7fr_5fr] gap-7">
              <section>
                <h2 className="type-title-md mb-4">
                  Team members ({members.length})
                </h2>
                {roster}
              </section>
              <section className="bg-card border border-dashed border-border rounded-xl p-7 text-center space-y-4">
                <Users
                  className="mx-auto text-secondary"
                  size={30}
                  aria-hidden
                />
                <h2 className="type-title-md">Planning is better together</h2>
                <p className="text-muted-foreground">
                  Invite trusted family members to help organize your wedding.
                </p>
                {familyButton}
              </section>
            </div>
          ) : (
            roster
          )}
        </>
      ) : (
        <>
          <h2 className="type-title-md">
            {tab === "requests" ? "Joining requests" : "Pending invitations"}
          </h2>
          <p className="mt-1 mb-5 type-body-sm text-muted-foreground">
            {tab === "requests"
              ? "Review family members who have accepted your invitation."
              : "Manage invitations that haven’t been accepted yet."}
          </p>
          <InvitationList
            {...controls}
            creator={creator}
            requests={tab === "requests"}
            items={tab === "requests" ? requests : invited}
            refresh={refresh}
          />
          {tab === "invitations" && past.length > 0 && (
            <details className="mt-6">
              <summary className="cursor-pointer type-label-lg mb-4">
                Past invitations ({past.length})
              </summary>
              <InvitationList
                {...controls}
                creator={creator}
                requests={false}
                items={past}
                refresh={refresh}
              />
            </details>
          )}
        </>
      )}
      {dialog && (
        <TeamDialog
          action={dialog}
          close={() => {
            setDialog(undefined);
            setError("");
          }}
          submit={(details) => submit(dialog, details)}
          busy={saving}
          refreshNotice={retry}
          error={error}
        />
      )}
    </main>
  );
}

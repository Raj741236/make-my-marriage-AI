import { useEffect, useState } from "react";
import { Users, Mail, Check, UserRoundMinus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Action, Invite, Member } from "../api/team";

const panel =
  "divide-y divide-border/60 rounded-xl bg-card border border-border/80 shadow-ambient";
const textButton =
  "nav-link cursor-pointer min-h-11 type-label-lg text-primary disabled:text-muted-foreground disabled:cursor-default";
const date = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
type Controls = {
  editable: boolean;
  busy: boolean;
  act: (action: Action) => void;
};

function Person({
  name,
  email,
  you,
}: {
  name: string;
  email?: string;
  you?: boolean;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
  return (
    <div className="flex items-center gap-3 min-w-0">
      <span
        aria-hidden
        className="grid place-items-center rounded-full size-10 shrink-0 type-label-lg bg-primary-container/10 text-primary"
      >
        {initials}
      </span>
      <div className="min-w-0">
        <p className="font-semibold">
          {name}{" "}
          {you && (
            <span className="ml-1 rounded bg-accent/50 text-secondary px-2 py-0.5 type-label-md">
              You
            </span>
          )}
        </p>
        {email && <p className="type-body-sm text-muted-foreground">{email}</p>}
      </div>
    </div>
  );
}

export function MemberList({
  members,
  editable,
  busy,
  act,
}: Controls & { members: Member[] }) {
  return (
    <ul className={panel} aria-label="Team members">
      {members.map((member) => (
        <li
          key={member.id}
          className="p-4 sm:px-6 flex flex-wrap gap-x-5 gap-y-2 items-center"
        >
          <div className="flex-1 min-w-[min(100%,13rem)]">
            <Person
              name={member.name}
              email={member.email}
              you={member.isCurrentUser}
            />
          </div>
          <div className="flex items-center flex-wrap gap-2 sm:gap-4 max-sm:pl-13">
            <span className="type-label-md text-muted-foreground">
              Joined {date(member.joinedAt)}
            </span>
            <span
              className={
                member.role === "admin"
                  ? "rounded-full bg-accent/50 text-secondary type-label-md px-3 py-1"
                  : "rounded-full bg-muted px-3 py-1 type-label-md"
              }
            >
              {member.role === "admin" ? "Admin" : "Manager"}
            </span>
            {editable && member.role === "manager" && (
              <button
                type="button"
                className={textButton + " inline-flex gap-1.5 items-center"}
                disabled={busy}
                onClick={() => act({ type: "remove", member })}
              >
                <UserRoundMinus size={16} aria-hidden />
                Remove member
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function secondsLeft(until: number) {
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}
function Resend({
  invite,
  busy,
  act,
}: Omit<Controls, "editable"> & { invite: Invite }) {
  const until = invite.deliveryQueuedAt
    ? Date.parse(invite.deliveryQueuedAt) + 60000
    : 0;
  const [seconds, setSeconds] = useState(() => secondsLeft(until));
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => {
      const left = secondsLeft(until);
      setSeconds(left);
      if (!left) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);
  return (
    <button
      type="button"
      className={textButton}
      disabled={busy || seconds > 0}
      onClick={() => act({ type: "resend", invite })}
    >
      {seconds ? "Resend in " + seconds + "s" : "Resend invitation"}
    </button>
  );
}

export function InvitationList({
  items,
  requests,
  creator,
  editable,
  busy,
  act,
  refresh,
}: Controls & {
  items: Invite[];
  requests: boolean;
  creator: boolean;
  refresh: () => void;
}) {
  const Icon = requests ? Users : Mail;
  if (!items.length)
    return (
      <div className={panel + " p-10 text-center text-muted-foreground"}>
        <Icon className="mx-auto mb-3 border-none" aria-hidden />
        {requests
          ? "No joining requests to review."
          : "No pending invitations."}
      </div>
    );
  return (
    <ul className={panel}>
      {items.map((invite) => {
        const partner = invite.intendedRole === "admin";
        const pending = invite.status === "invited";
        const delivery = invite.deliveryStatus;
        const checking =
          delivery === "queued" ||
          delivery === "running" ||
          delivery === "uncertain";
        const label = requests
          ? "Awaiting approval"
          : delivery === "failed"
            ? "Delivery failed"
            : !pending
              ? invite.status === "expired"
                ? "Expired"
                : "Canceled"
              : delivery === "uncertain"
                ? "Delivery unconfirmed"
                : checking
                  ? "Sending…"
                  : "Pending";
        return (
          <li
            key={invite.id + "-" + invite.tokenVersion}
            className="p-4 sm:p-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
          >
            <div className="min-w-0">
              <Person name={invite.inviteeName} email={invite.email} />
              <div className="mt-2 sm:ml-13 space-y-2 type-body-sm text-muted-foreground">
                <p>
                  <span className="rounded-full bg-accent/40 px-2 py-1 type-label-md text-secondary">
                    {label}
                  </span>{" "}
                  · {partner ? "Partner (Admin)" : "Family (Manager)"}
                </p>
                <p>
                  {requests && invite.claimedAt ? (
                    "Accepted " + date(invite.claimedAt)
                  ) : (
                    <>
                      Invited{" "}
                      {date(invite.deliveryQueuedAt ?? invite.createdAt)}
                      {pending && " · Expires " + date(invite.expiresAt)}
                    </>
                  )}
                </p>
                {pending && delivery === "uncertain" && (
                  <p>
                    Check with the recipient before canceling and sending a new
                    link.
                  </p>
                )}
              </div>
            </div>
            {editable && (
              <div className="flex flex-wrap gap-x-5 gap-y-2 items-center lg:shrink-0">
                {requests ? (
                  <>
                    <Button
                      className="min-h-11"
                      disabled={busy}
                      onClick={() => act({ type: "approve", invite })}
                    >
                      <Check size={16} aria-hidden />
                      Approve
                    </Button>
                    <button
                      className={textButton}
                      disabled={busy}
                      onClick={() => act({ type: "reject", invite })}
                    >
                      Reject
                    </button>
                  </>
                ) : (
                  pending && (
                    <>
                      {checking ? (
                        <button
                          className={textButton + " flex gap-2 items-center"}
                          disabled={busy}
                          onClick={refresh}
                        >
                          <RefreshCw size={16} aria-hidden />
                          Check status
                        </button>
                      ) : (
                        (!partner || creator) && (
                          <Resend invite={invite} busy={busy} act={act} />
                        )
                      )}
                      <button
                        className={textButton}
                        disabled={busy}
                        onClick={() => act({ type: "cancel", invite })}
                      >
                        Cancel invitation
                      </button>
                    </>
                  )
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

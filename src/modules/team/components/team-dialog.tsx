import { useLayoutEffect, useRef } from "react";
import { Heart, UserRoundPlus, TriangleAlert, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { inviteeSchema } from "../schemas/invitation";
import type { Action, Details } from "../api/team";

const labels = {
  partner: "Invite your partner",
  family: "Invite family member",
  remove: "Remove member",
  cancel: "Cancel invitation",
  reject: "Reject request",
  approve: "Approve request",
  resend: "Resend invitation",
};
export function TeamDialog({
  action,
  close,
  submit,
  busy,
  refreshNotice,
  error,
}: {
  action: Action;
  close: () => void;
  submit: (details?: Details) => Promise<void>;
  busy: boolean;
  refreshNotice: React.ReactNode;
  error: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Details>({ resolver: zodResolver(inviteeSchema) });
  const partner = action.type === "partner";
  const inviting = partner || action.type === "family";
  const Icon = partner ? Heart : inviting ? UserRoundPlus : TriangleAlert;
  // Close while the dialog is still mounted so the browser restores focus to its opener.
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    node.querySelector("input")?.focus();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="team-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      className="m-auto w-[min(30rem,92vw)] max-h-[90dvh] rounded-2xl bg-card p-5 text-foreground shadow-xl backdrop:bg-foreground/45 sm:p-8 wrap-anywhere"
    >
      <div className="flex justify-between items-start">
        <Icon
          aria-hidden
          className="size-11 rounded-full bg-accent/40 p-2.5 text-primary"
        />
        <button
          className="nav-link cursor-pointer grid size-11 place-items-center"
          type="button"
          aria-label="Close dialog"
          disabled={busy}
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      <h2 id="team-dialog-title" className="type-headline-sm mt-4">
        {labels[action.type]}
      </h2>
      <form
        method="post"
        noValidate
        onSubmit={
          inviting
            ? handleSubmit((data) => submit(data))
            : (e) => {
                e.preventDefault();
                void submit();
              }
        }
      >
        <p className="mt-2 text-muted-foreground">
          {partner ? (
            "Your partner will have full administrator access as soon as they accept. You can invite one partner."
          ) : action.type === "family" ? (
            "They’ll be able to help plan your wedding as a manager once an administrator approves their request."
          ) : action.type === "remove" ? (
            <>
              <strong>{action.member.name}</strong> ({action.member.email}) will
              lose access to this wedding. Their account will stay active.
            </>
          ) : "invite" in action ? (
            <>
              <strong>{action.invite.inviteeName}</strong> (
              {action.invite.email}){" "}
              {action.type === "cancel"
                ? "will no longer be able to use this link."
                : "will need a new invitation to join this wedding."}
            </>
          ) : null}
        </p>
        {inviting && (
          <fieldset disabled={busy} className="mt-5 space-y-4">
            <FormField
              id="invite-name"
              label={partner ? "Partner’s full name" : "Full name"}
              autoComplete="off"
              {...register("inviteeName")}
              error={errors.inviteeName?.message}
            />
            <FormField
              id="invite-email"
              label="Email address"
              type="email"
              autoComplete="off"
              {...register("email")}
              error={errors.email?.message}
            />
          </fieldset>
        )}
        {refreshNotice}
        {error && (
          <p role="alert" className="mt-4 text-destructive">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            className="nav-link cursor-pointer min-h-11 rounded-lg border border-border px-5 type-label-lg"
            type="button"
            disabled={busy}
            onClick={close}
          >
            {action.type === "cancel" ? "Keep invitation" : "Cancel"}
          </button>
          <Button
            type="submit"
            disabled={busy}
            className={inviting ? "" : "bg-destructive"}
          >
            {busy
              ? "Saving…"
              : inviting
                ? "Send invitation"
                : labels[action.type]}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

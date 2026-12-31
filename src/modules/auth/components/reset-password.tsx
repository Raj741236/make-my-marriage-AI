"use client";
import { useCallback, useEffect, useState } from "react";
import { CircleCheck, Link2Off, LockKeyhole, LoaderCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ActionLink } from "@/components/ui/action-link";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { linkSchema, resetFormSchema } from "../schemas/recovery";
import { passwordHint } from "../schemas/register";
import {
  BackToLogin,
  Intro,
  Notice,
  Submit,
  useRecoveryRequest,
} from "./recovery-ui";

type Stage = "checking" | "retry" | "invalid" | "ready" | "done";
const messages = {
  checking: {
    icon: LoaderCircle,
    title: "Checking your reset link...",
    description: "Please wait while we verify your link.",
  },
  retry: {
    icon: Link2Off,
    title: "We couldn’t verify your link.",
    description: "Try checking the link again.",
  },
  invalid: {
    icon: Link2Off,
    title: "Reset link unavailable.",
    description:
      "This link is invalid, expired or already used. Request a new link to continue.",
  },
  ready: {
    icon: LockKeyhole,
    title: "Reset your password.",
    description: "Choose a new password for your account.",
  },
  done: {
    icon: CircleCheck,
    title: "Password reset successful.",
    description:
      "Your password has been updated. Log in with your new password.",
  },
};

export function ResetPassword() {
  const [token, setToken] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [stage, setStage] = useState<Stage>("checking");
  const { send, pending, error } = useRecoveryRequest();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isReady },
  } = useForm({
    resolver: zodResolver(resetFormSchema),
    mode: "onTouched",
    defaultValues: { newPassword: "", confirmPassword: "" },
  });
  const validate = useCallback(
    async (value: string) => {
      if (!value) {
        value = new URLSearchParams(location.hash.slice(1)).get("token") ?? "";
        history.replaceState(history.state, "", location.pathname);
        const parsed = linkSchema.safeParse({ token: value });
        if (!parsed.success) {
          setStage("invalid");
          return;
        }
        setToken(parsed.data.token);
      }
      const status = await send("reset-password/validate", {
        token: value,
      });
      if (status === 410) setToken("");
      setStage(status === 204 ? "ready" : status === 410 ? "invalid" : "retry");
    },
    [send],
  );
  useEffect(() => {
    // Let Strict Mode's first cleanup cancel initialization before reading the fragment.
    const timer = setTimeout(() => void validate(""), 0);
    // Opening a second email link in this tab may only change the hash.
    function onLink() {
      if (location.hash.startsWith("#token=")) location.reload();
    }
    window.addEventListener("hashchange", onLink);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", onLink);
    };
  }, [validate]);

  return (
    <>
      <Intro {...messages[stage]} />
      <Notice error={error} />
      {stage === "retry" && (
        <Button
          disabled={pending}
          className="w-full"
          onClick={() => validate(token)}
        >
          {pending ? "Checking..." : "Try again"}
        </Button>
      )}
      {stage === "invalid" && (
        <ActionLink href="/forgot-password" className="w-full">
          Request new reset link
        </ActionLink>
      )}
      {stage === "ready" && (
        <form
          method="post"
          noValidate
          onSubmit={(event) => {
            setShowNew(false);
            setShowConfirm(false);
            return handleSubmit(async ({ newPassword }) => {
              const status = await send("reset-password", {
                token,
                newPassword,
              });
              if (status === 204 || status === 410) {
                setToken("");
                reset();
                setStage(status === 204 ? "done" : "invalid");
              }
            })(event);
          }}
        >
          <fieldset
            disabled={!isReady || pending}
            className="space-y-5 min-w-0"
          >
            <FormField
              id="newPassword"
              passwordVisibility={{ visible: showNew, onChange: setShowNew }}
              type="password"
              autoComplete="new-password"
              required
              label="New password"
              placeholder="Enter a new password"
              {...register("newPassword")}
              hint={passwordHint}
              error={errors.newPassword?.message}
            />
            <FormField
              id="confirmPassword"
              passwordVisibility={{
                visible: showConfirm,
                onChange: setShowConfirm,
              }}
              type="password"
              autoComplete="new-password"
              required
              label="Confirm password"
              placeholder="Confirm your new password"
              {...register("confirmPassword")}
              error={errors.confirmPassword?.message}
              reserveErrorFor="Please confirm your new password."
            />
            <Submit
              pending={pending}
              label="Reset password"
              loading="Resetting password..."
            />
          </fieldset>
        </form>
      )}
      {stage === "done" ? (
        <ActionLink href="/login" className="w-full">
          Back to log in
        </ActionLink>
      ) : (
        <BackToLogin />
      )}
    </>
  );
}

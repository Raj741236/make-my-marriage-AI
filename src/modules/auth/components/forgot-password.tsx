"use client";
import { useEffect, useState } from "react";
import { LockKeyhole, MailCheck, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormField } from "@/components/ui/form-field";
import { ActionLink } from "@/components/ui/action-link";
import { forgotSchema } from "../schemas/recovery";
import { emailLengthError } from "../schemas/account-fields";
import {
  BackToLogin,
  Intro,
  Submit,
  Notice,
  textLink,
  useRecoveryRequest,
} from "./recovery-ui";

export function ForgotPassword() {
  const [address, setAddress] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [end, setEnd] = useState(0);
  const [resent, setResent] = useState(false);
  const { send, pending, error, setError } = useRecoveryRequest();
  const {
    register,
    handleSubmit,
    formState: { errors, isReady },
  } = useForm({
    resolver: zodResolver(forgotSchema),
    mode: "onTouched",
    defaultValues: { email: "" },
  });
  const counting = seconds > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(
      () => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000))),
      500,
    );
    return () => clearInterval(timer);
  }, [counting, end]);
  async function request(email: string) {
    setResent(false);
    if ((await send("forgot-password", { email })) === 202) {
      setResent(!!address);
      setAddress(email);
      setEnd(Date.now() + 30000);
      setSeconds(30);
    }
  }
  return (
    <>
      <Intro
        icon={address ? MailCheck : LockKeyhole}
        title={address ? "Check your email." : "Forgot your password?"}
        description={
          address
            ? "If an account exists with this email address, you’ll receive a password reset link shortly."
            : "Enter your email address and we’ll send you instructions to reset your password."
        }
      />
      <Notice error={error} />
      {address ? (
        <div className="space-y-5">
          <p className="flex items-center gap-3 bg-primary-container/5 rounded-lg px-4 py-3 font-medium">
            <Mail size={18} className="shrink-0" aria-hidden />
            {address}
          </p>
          <p className="type-body-sm text-muted-foreground">
            Check your spam folder too. Only the latest link works and it
            expires in 15 minutes.
          </p>
          <ActionLink className="w-full" href="/login">
            Back to log in
          </ActionLink>
          <div className="text-center type-body-sm">
            <p role="status">
              {pending
                ? "Sending reset link..."
                : resent
                  ? "Another reset link was requested."
                  : ""}
            </p>
            Didn’t receive it?{" "}
            <button
              className={textLink + " min-h-10"}
              disabled={pending || counting}
              onClick={() => request(address)}
            >
              {counting
                ? "Resend available in " + seconds + " s"
                : "Resend email"}
            </button>
            <div>
              <button
                className={textLink + " min-h-10"}
                disabled={pending}
                onClick={() => {
                  setAddress("");
                  setResent(false);
                  setError("");
                  setSeconds(0);
                }}
              >
                Change email address
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <form
            method="post"
            noValidate
            onSubmit={(event) =>
              handleSubmit(({ email }) => request(email))(event)
            }
          >
            <fieldset
              disabled={!isReady || pending}
              className="space-y-4 min-w-0"
            >
              <FormField
                id="email"
                label="Email address"
                autoComplete="email"
                type="email"
                placeholder="Enter your email address"
                required
                {...register("email")}
                error={errors.email?.message}
                reserveErrorFor={emailLengthError}
              />
              <Submit
                pending={pending}
                label="Send reset link"
                loading="Sending reset link..."
              />
            </fieldset>
          </form>
          <BackToLogin />
        </>
      )}
    </>
  );
}

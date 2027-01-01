"use client";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { FormField, FieldError } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { submitRegistration } from "../api/register";
import { RegistrationSuccess } from "./registration-success";
import { InvitationNotice } from "@/modules/team/components/invitation-context";
import {
  registerFormSchema,
  passwordHint,
  type RegistrationFields,
} from "../schemas/register";

const link = "nav-link text-primary-container font-medium";
export function RegisterForm() {
  const [complete, setComplete] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);
  const [apiPending, setApiPending] = useState(false);
  const submitLock = useRef(false);
  const focusField = useRef<"name" | "email" | "password" | null>(null);
  const banner = useRef<HTMLParagraphElement>(null);
  const {
    setError,
    setFocus,
    clearErrors,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isReady, touchedFields, submitCount },
  } = useForm<RegistrationFields>({
    resolver: zodResolver(registerFormSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      accepted: false,
    },
  });

  useEffect(() => {
    if (isSubmitting || complete) return;
    if (focusField.current) {
      setFocus(focusField.current);
      focusField.current = null;
    } else if (errors.root?.server) {
      banner.current?.focus();
    }
  }, [isSubmitting, complete, errors.root?.server, setFocus]);

  useEffect(() => {
    if (!retryAfter) return;
    const timer = window.setTimeout(() => {
      setRetryAfter(0);
      clearErrors("root.server");
    }, retryAfter * 1000);
    return () => window.clearTimeout(timer);
  }, [retryAfter, clearErrors]);

  async function createAccount(values: RegistrationFields) {
    setApiPending(true);
    const result = await submitRegistration(values);
    if (result.kind === "created") {
      reset();
      setComplete(true);
    } else if (result.kind === "invalid") {
      for (const { field, message } of result.details) {
        setError(field, { type: "server", message });
      }
      focusField.current = result.details[0].field;
    } else {
      setRetryAfter(result.retryAfter ?? 0);
      setError("root.server", { type: "server", message: result.message });
    }
  }

  if (complete) return <RegistrationSuccess />;
  return (
    <>
      <h1 className="type-headline-md lg:text-4xl lg:leading-[2.75rem]">
        Create your account.
      </h1>
      <p className="mt-2 text-muted-foreground">
        Start your journey to a beautifully organized wedding.
      </p>
      <p className="mt-2 type-body-sm text-primary">
        Testing only. Use fictional details and a unique test password. This
        creates a test account.
      </p>
      <InvitationNotice />
      <span role="status" className="sr-only">
        {apiPending ? "Creating your account…" : ""}
      </span>
      <form
        method="post"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          if (submitLock.current || retryAfter) return;
          submitLock.current = true;
          try {
            await handleSubmit(createAccount)(event);
          } finally {
            setApiPending(false);
            submitLock.current = false;
          }
        }}
        aria-busy={apiPending}
        className="mt-6"
      >
        <fieldset
          disabled={!isReady || isSubmitting}
          className="space-y-4 min-w-0"
        >
          <FormField
            id="name"
            label="Full name"
            autoComplete="name"
            placeholder="Enter your full name"
            required
            {...register("name")}
            error={errors.name?.message}
          />
          <FormField
            id="email"
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="Enter your email address"
            required
            {...register("email")}
            error={errors.email?.message}
          />
          <FormField
            id="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder="Create a password"
            required
            {...register("password", {
              deps:
                touchedFields.confirmPassword || submitCount
                  ? "confirmPassword"
                  : undefined,
            })}
            hint={passwordHint}
            error={errors.password?.message}
          />
          <FormField
            id="confirm-password"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            placeholder="Confirm your password"
            required
            {...register("confirmPassword")}
            error={errors.confirmPassword?.message}
          />
          <div className="space-y-2">
            <div className="flex items-start gap-3 type-body-sm text-muted-foreground">
              <input
                className="size-6 shrink-0 accent-primary-container cursor-pointer"
                id="accepted"
                type="checkbox"
                required
                aria-invalid={!!errors.accepted}
                aria-describedby={errors.accepted ? "terms-error" : undefined}
                {...register("accepted")}
              />
              <label htmlFor="accepted" className="text-pretty">
                I acknowledge the draft{" "}
                <Link
                  href="/terms"
                  tabIndex={0}
                  className={link}
                  target="_blank"
                  rel="noopener"
                >
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy"
                  tabIndex={0}
                  className={link}
                  target="_blank"
                  rel="noopener"
                >
                  Privacy Policy
                </Link>
                .
              </label>
            </div>
            <FieldError id="terms-error" message={errors.accepted?.message} />
          </div>
          {errors.root?.server && (
            <p
              ref={banner}
              tabIndex={-1}
              role="alert"
              className="rounded-lg border border-destructive/40 p-3 text-destructive type-body-sm"
            >
              {errors.root.server.message}
            </p>
          )}
          <Button
            type="submit"
            className="w-full"
            disabled={isSubmitting || retryAfter > 0}
          >
            {apiPending ? (
              <>
                <LoaderCircle size={18} className="motion-safe:animate-spin" />
                Creating your account…
              </>
            ) : (
              "Create account"
            )}
          </Button>
        </fieldset>
      </form>
      <p className="mt-6 text-center type-body-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" tabIndex={0} className={link}>
          Log in
        </Link>
      </p>
    </>
  );
}

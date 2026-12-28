"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { CircleCheck, LoaderCircle } from "lucide-react";
import { FormField, FieldError } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { ActionLink } from "@/components/ui/action-link";
import {
  registerFormSchema,
  passwordHint,
  type RegistrationFields,
} from "../schemas/register";

const link = "nav-link text-primary-container font-medium";
export function RegisterForm() {
  const [stage, setStage] = useState<"initial" | "complete" | "retry">(
    "initial",
  );
  const {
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

  async function previewRegistration() {
    // Simulate the pending state until the registration endpoint is implemented.
    await new Promise((resolve) => setTimeout(resolve, 850));
    reset();
    setStage("complete");
  }

  if (stage === "complete")
    return (
      <div className="space-y-5">
        <CircleCheck className="text-primary-container" size={42} />
        <h1
          tabIndex={-1}
          ref={(node) => {
            node?.focus();
          }}
          className="type-headline-md"
        >
          Registration preview complete
        </h1>
        <p>
          Your details passed validation. This preview didn’t create an account
          or save your information.
        </p>
        <ActionLink className="w-full" href="/">
          Back to home
        </ActionLink>
        <button
          type="button"
          className={link + " cursor-pointer"}
          onClick={() => setStage("retry")}
        >
          Try the form again
        </button>
      </div>
    );
  return (
    <>
      <h1 className="type-headline-md lg:text-4xl lg:leading-[44px]">
        Create your account.
      </h1>
      <p className="mt-2 text-muted-foreground">
        Start your journey to a beautifully organized wedding.
      </p>
      <p className="mt-2 type-body-sm text-primary">
        Preview only. Use sample details. No account will be created.
      </p>
      <form
        method="post"
        noValidate
        onSubmit={handleSubmit(previewRegistration)}
        aria-busy={isSubmitting}
        className="mt-6"
      >
        <fieldset
          disabled={!isReady || isSubmitting}
          className="space-y-4 min-w-0"
        >
          <FormField
            id="name"
            label="Full name"
            autoFocus={stage === "retry"}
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
                className="mt-0.5 size-4 shrink-0 accent-primary-container cursor-pointer"
                id="accepted"
                type="checkbox"
                required
                aria-invalid={!!errors.accepted}
                aria-describedby={errors.accepted ? "terms-error" : undefined}
                {...register("accepted")}
              />
              <label htmlFor="accepted">
                I acknowledge the draft{" "}
                <Link
                  href="/terms"
                  className={link}
                  target="_blank"
                  rel="noopener"
                >
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy"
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
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <LoaderCircle size={18} className="motion-safe:animate-spin" />
                Running registration preview…
              </>
            ) : (
              "Create account"
            )}
          </Button>
        </fieldset>
      </form>
      <p className="mt-6 text-center type-body-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className={link}>
          Log in
        </Link>
      </p>
    </>
  );
}

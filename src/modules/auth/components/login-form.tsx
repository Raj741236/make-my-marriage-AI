"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { previewLogin } from "../services/login-preview";
import { emailLengthError } from "../schemas/account-fields";
import {
  loginSchema,
  passwordRequiredError,
  type LoginFields,
} from "../schemas/login";

const link =
  "font-medium text-primary-container transition-colors hover:text-primary";

function revealFocus(target: Element) {
  const { top, bottom } = target.getBoundingClientRect();
  const style = getComputedStyle(target);
  const clearance = Math.max(
    0,
    parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset),
  );
  const above = Math.floor(top - clearance);
  const below = Math.ceil(bottom + clearance - window.innerHeight);
  // Native scroll margins can be smaller than the current focus outline.
  if (above < 0 || below > 0)
    window.scrollBy({ top: above < 0 ? above : below, behavior: "instant" });
}

export function LoginForm() {
  const [state, setState] = useState<
    "idle" | "pending" | "invalid" | "error" | "complete"
  >("idle");
  const [visible, setVisible] = useState(false);
  const attempt = useRef<AbortController | null>(null);
  const fields = useRef<HTMLFieldSetElement>(null);
  const banner = useRef<HTMLParagraphElement>(null);
  const completion = useRef<HTMLParagraphElement>(null);
  const pending = state === "pending";
  const {
    register,
    resetField,
    handleSubmit,
    formState: { errors, isReady },
  } = useForm<LoginFields>({
    resolver: zodResolver(loginSchema),
    mode: "onTouched",
    defaultValues: { email: "", password: "" },
  });

  useEffect(() => () => attempt.current?.abort(), []);
  useEffect(() => {
    // Some browsers scroll just enough for the control, clipping the outline.
    // Wait for native Tab navigation and leave pointer interactions alone.
    let frame: number;
    function onTab(event: KeyboardEvent) {
      if (event.key !== "Tab") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const active = document.activeElement;
        if (active?.matches("main :focus-visible")) revealFocus(active);
      });
    }
    document.addEventListener("keydown", onTab);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onTab);
    };
  }, []);
  useEffect(() => {
    if (state === "idle" || state === "pending") return;
    const result = state === "complete" ? completion.current : banner.current;
    if (!result) return;

    // Preserve navigation during the wait, even when the result shifts the link.
    const active = document.activeElement;
    const navigated =
      active &&
      active !== document.body &&
      active !== document.documentElement &&
      !fields.current?.contains(active);
    const target = navigated ? active : result;
    if (!navigated) result.focus({ preventScroll: true });
    revealFocus(target);
  }, [state]);

  return (
    <>
      <form
        method="post"
        noValidate
        className="mt-8"
        aria-busy={pending}
        onChange={() => {
          if (!pending) setState("idle");
        }}
        onSubmit={async (event) => {
          event.preventDefault();
          // Lock before async validation, but announce progress only after it passes.
          if (attempt.current) return;
          setVisible(false);
          const controller = new AbortController();
          attempt.current = controller;
          try {
            await handleSubmit(
              async ({ email }) => {
                if (controller.signal.aborted) return;
                setState("pending");
                const result = await previewLogin(email, controller.signal);
                if (result === "complete") resetField("password");
                if (result !== "cancelled") setState(result);
              },
              () => setState("idle"),
            )(event);
          } catch {
            if (!controller.signal.aborted) setState("error");
          } finally {
            attempt.current = null;
          }
        }}
      >
        {(state === "invalid" || state === "error") && (
          <p
            ref={banner}
            role="alert"
            tabIndex={-1}
            className="mb-6 scroll-m-2 flex items-start gap-3 rounded-lg bg-destructive/5 px-4 py-3 type-body-sm text-destructive"
          >
            <CircleAlert
              size={18}
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />
            {state === "invalid"
              ? "Incorrect email or password. Please try again."
              : "We couldn’t complete the login preview. Please try again."}
          </p>
        )}
        {/* Keep native submission disabled until React can handle the preview. */}
        <fieldset
          ref={fields}
          disabled={!isReady || pending}
          className="min-w-0 space-y-1"
        >
          <FormField
            id="email"
            type="email"
            label="Email address"
            autoComplete="email"
            placeholder="Enter your email address"
            className="placeholder-shown:text-ellipsis"
            required
            {...register("email")}
            error={errors.email?.message}
            reserveErrorFor={emailLengthError}
          />
          <div>
            <FormField
              id="password"
              type="password"
              label="Password"
              autoComplete="current-password"
              passwordVisibility={{ visible, onChange: setVisible }}
              placeholder="Enter your password"
              className="placeholder-shown:text-ellipsis"
              required
              {...register("password")}
              error={errors.password?.message}
              reserveErrorFor={passwordRequiredError}
            />
            <div className="flex justify-end type-body-sm">
              {pending ? (
                <span
                  role="link"
                  aria-disabled="true"
                  className="font-medium text-muted-foreground"
                >
                  Forgot password?
                </span>
              ) : (
                <Link href="/forgot-password" tabIndex={0} className={link}>
                  Forgot password?
                </Link>
              )}
            </div>
          </div>
          <div className="pt-5">
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? (
                <>
                  <LoaderCircle
                    size={18}
                    aria-hidden="true"
                    className="motion-safe:animate-spin"
                  />
                  Logging in...
                </>
              ) : (
                "Log in"
              )}
            </Button>
          </div>
        </fieldset>
      </form>
      <p
        ref={completion}
        role="status"
        tabIndex={state === "complete" ? -1 : undefined}
        className="scroll-m-2 type-body-sm text-primary text-center"
      >
        {pending && <span className="sr-only">Logging in...</span>}
        {state === "complete" && (
          <span className="mt-3 block">
            Login preview completed. Authentication is not connected yet.
          </span>
        )}
      </p>
      <p className="mt-7 text-center type-body-sm text-muted-foreground">
        New to Make My Marriage?{" "}
        <Link href="/register" tabIndex={0} className={`${link} scroll-m-2`}>
          Create an account
        </Link>
      </p>
    </>
  );
}

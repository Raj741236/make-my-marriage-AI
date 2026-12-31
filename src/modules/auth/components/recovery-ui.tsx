"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, LoaderCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const textLink =
  "cursor-pointer font-medium text-primary-container hover:text-primary disabled:text-muted-foreground disabled:cursor-default";

export function BackToLogin() {
  return (
    <Link
      href="/login"
      className={
        textLink +
        " mt-6 flex items-center justify-center gap-2 min-h-10 type-body-sm"
      }
    >
      <ArrowLeft size={16} />
      Back to log in
    </Link>
  );
}

export function Intro({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const initial = useRef(title);
  useEffect(() => {
    if (title !== initial.current && document.activeElement === document.body)
      heading.current?.focus();
    initial.current = title;
  }, [title]);
  return (
    <div className="mb-7">
      <div className="mb-5 grid size-12 place-items-center rounded-xl bg-primary-container/10 text-primary-container">
        <Icon aria-hidden size={24} />
      </div>
      <h1
        tabIndex={-1}
        ref={heading}
        className="type-headline-md lg:text-4xl lg:leading-[2.75rem]"
      >
        {title}
      </h1>
      <p className="mt-2 text-muted-foreground">{description}</p>
    </div>
  );
}

export function Submit({
  pending,
  label,
  loading,
}: {
  pending: boolean;
  label: string;
  loading: string;
}) {
  return (
    <>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? (
          <>
            <LoaderCircle
              aria-hidden
              size={18}
              className="motion-safe:animate-spin"
            />
            {loading}
          </>
        ) : (
          label
        )}
      </Button>
      <span role="status" className="sr-only">
        {pending ? loading : ""}
      </span>
    </>
  );
}

export function Notice({ error }: { error: string }) {
  const notice = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error && document.activeElement === document.body)
      notice.current?.focus();
  }, [error]);
  return error ? (
    <p
      ref={notice}
      tabIndex={-1}
      role="alert"
      className="mb-4 rounded-lg bg-destructive/5 p-3 type-body-sm text-destructive"
    >
      {error}
    </p>
  ) : null;
}

export function useRecoveryRequest() {
  const active = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  const send = useCallback(
    async (path: string, body: Record<string, string>) => {
      if (active.current) return;
      const controller = new AbortController();
      active.current = controller;
      setPending(true);
      setError("");
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch("/api/v1/auth/" + path, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-MMM-Request": "1" },
          body: JSON.stringify(body),
          redirect: "error",
          signal: controller.signal,
        });
        if (active.current !== controller) return;
        if (response.status === 429)
          setError(
            "Too many attempts. Try again in " +
              (Number(response.headers.get("Retry-After")) || 30) +
              " seconds.",
          );
        else if (response.status === 403)
          setError("Please use the configured application address.");
        else if (
          response.status !== 410 &&
          response.status !== (path === "forgot-password" ? 202 : 204)
        )
          setError(
            "Password recovery is temporarily unavailable. Please try again.",
          );
        return response.status;
      } catch {
        if (active.current === controller)
          setError(
            "We couldn’t confirm your request. Check your connection and try again.",
          );
      } finally {
        clearTimeout(timer);
        if (active.current === controller) {
          active.current = null;
          setPending(false);
        }
      }
    },
    [],
  );
  return { send, pending, error, setError };
}

"use client";
import { useSyncExternalStore } from "react";

const key = "mmm:invitation";
export function readInvitation() {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
export function forgetInvitation() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Storage may be blocked. */
  }
}

export function takeInvitation() {
  const fragment = location.hash;
  if (!fragment) return readInvitation();
  history.replaceState(history.state, "", location.pathname);
  forgetInvitation();
  const token = new URLSearchParams(fragment.slice(1)).get("token");
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  sessionStorage.setItem(key, token);
  return token;
}
const subscribe = () => () => {};
export function useInvitation() {
  return useSyncExternalStore(
    subscribe,
    () => !!readInvitation(),
    () => false,
  );
}
export function InvitationNotice() {
  const active = useInvitation();
  if (!active) return null;
  return (
    <p className="mt-4 rounded-lg bg-accent/40 p-3 type-body-sm">
      Use the email address that received your wedding invitation. You’ll review
      it after login.{" "}
      <a href="/invite" className="nav-link font-semibold text-primary">
        View invitation
      </a>
    </p>
  );
}

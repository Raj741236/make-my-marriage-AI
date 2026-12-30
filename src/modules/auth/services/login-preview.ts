// Temporary, browser-only simulation. The caller supplies only a normalized email.
export function previewLogin(email: string, signal: AbortSignal) {
  return new Promise<"invalid" | "complete" | "cancelled">(
    (resolve, reject) => {
      if (signal.aborted) return resolve("cancelled");
      function finish() {
        signal.removeEventListener("abort", cancel);
        resolve(email === "invalid@example.com" ? "invalid" : "complete");
      }

      function cancel() {
        window.clearTimeout(timer);
        resolve("cancelled");
      }
      // Only the isolated Playwright server exposes this credential-free control.
      const held =
        process.env.NODE_ENV === "development" &&
        process.env.NEXT_PUBLIC_MMM_E2E === "1" &&
        !window.dispatchEvent(
          new CustomEvent("mmm:login-preview", {
            cancelable: true,
            detail: { signal, finish, reject },
          }),
        );
      const timer = held ? undefined : window.setTimeout(finish, 1500);
      signal.addEventListener("abort", cancel, { once: true });
    },
  );
}

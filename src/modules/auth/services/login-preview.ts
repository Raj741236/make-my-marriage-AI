// Temporary, browser-only simulation. The caller supplies only a normalized email.
export function previewLogin(email: string, signal: AbortSignal) {
  return new Promise<"invalid" | "complete" | "cancelled">((resolve) => {
    if (signal.aborted) return resolve("cancelled");
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve(email === "invalid@example.com" ? "invalid" : "complete");
    }, 1500);

    function cancel() {
      window.clearTimeout(timer);
      resolve("cancelled");
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

import type { LoginFields } from "../schemas/login";

export async function submitLogin(
  { email, password }: LoginFields,
  signal: AbortSignal,
) {
  const response = await fetch("/api/v1/auth/login", {
    method: "POST",
    mode: "same-origin",
    redirect: "error",
    headers: { "Content-Type": "application/json", "X-MMM-Request": "1" },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
  switch (response.status) {
    case 200: {
      const body = await response.json();
      if (
        body?.success === true &&
        typeof body.data?.user?.id === "string" &&
        body.data.user.id
      )
        return {
          destination: body.data.membership ? "/dashboard" : "/onboarding",
        };
      throw new Error("Unexpected login response");
    }
    case 401:
      return "Incorrect email or password. Please try again.";
    case 403:
      return "Login is unavailable from this address. Please use the configured application URL.";
    case 413:
      return "Your login details are too long. Please shorten them.";
    case 422:
      return "Please check your email and password.";
    case 429: {
      const seconds = Number(response.headers.get("Retry-After"));
      return Number.isInteger(seconds) && seconds > 0 && seconds <= 86400
        ? "Too many attempts. Try again at " +
            new Date(Date.now() + seconds * 1000).toLocaleTimeString() +
            "."
        : "Too many attempts. Please try again later.";
    }
    default:
      return "Login is temporarily unavailable. Please try again later.";
  }
}

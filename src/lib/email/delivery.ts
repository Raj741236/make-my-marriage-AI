import { z } from "zod";
import { prepareGmail } from "./gmail.ts";
import { prepareMailpit } from "./mailpit.ts";
import { prepareSes } from "./ses.ts";
import { recoveryMessage } from "./templates.ts";

export type SendRecoveryMail = (to: string, token?: string) => Promise<void>;

export async function prepareRecoveryMail(
  resolveCredentials?: Parameters<typeof prepareSes>[0],
): Promise<SendRecoveryMail> {
  const {
    EMAIL_PROVIDER: provider = "mailpit",
    APP_URL: origin = "http://localhost:3000",
    EMAIL_FROM: from = provider === "mailpit"
      ? "Make My Marriage <noreply@makemymarriage.test>"
      : "",
  } = process.env;
  const url = URL.parse(origin);
  const address = from.match(/^Make My Marriage <([^<>]+)>$/)?.[1] ?? from;
  if (
    process.env.NODE_ENV === "production" ||
    !url ||
    url.origin !== origin ||
    !["http:", "https:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    !z.email().safeParse(address).success ||
    /[\r\n]/.test(from) ||
    !["mailpit", "ses", "gmail"].includes(provider) ||
    (provider === "ses" && address.endsWith(".test"))
  ) {
    throw Error("Invalid recovery email configuration.");
  }

  try {
    const send =
      provider === "ses"
        ? await prepareSes(resolveCredentials)
        : provider === "gmail"
          ? await prepareGmail(address)
          : await prepareMailpit();
    return async (to, token) => {
      try {
        if (!z.email().safeParse(to).success) throw Error();
        await send(recoveryMessage(origin, from, to, token));
      } catch {
        // Never forward provider errors containing recipients, credentials or links.
        throw Error("Recovery email delivery failed.");
      }
    };
  } catch {
    throw Error("Recovery email provider unavailable.");
  }
}

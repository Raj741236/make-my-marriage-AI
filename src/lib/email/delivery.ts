import { z } from "zod";
import { prepareGmail } from "./gmail.ts";
import { prepareMailpit } from "./mailpit.ts";
import { prepareSes } from "./ses.ts";
import { recoveryMessage, type EmailMessage } from "./templates.ts";
import { invitationMessage } from "./invitation-templates.ts";

export type SendRecoveryMail = (to: string, token?: string) => Promise<void>;

export async function prepareRecoveryMail(
  resolveCredentials?: Parameters<typeof prepareSes>[0],
): Promise<SendRecoveryMail> {
  return prepareMail("Recovery", recoveryMessage, resolveCredentials);
}

export function prepareInvitationMail() {
  return prepareMail("Team invitation", invitationMessage);
}

async function prepareMail<Args extends unknown[]>(
  label: string,
  render: (
    origin: string,
    from: string,
    to: string,
    ...args: Args
  ) => EmailMessage,
  resolveCredentials?: Parameters<typeof prepareSes>[0],
) {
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
    throw Error("Invalid email configuration.");
  }

  try {
    const send =
      provider === "ses"
        ? await prepareSes(resolveCredentials)
        : provider === "gmail"
          ? await prepareGmail(address)
          : await prepareMailpit();
    return async (to: string, ...args: Args) => {
      try {
        if (!z.email().safeParse(to).success) throw Error();
        await send(render(origin, from, to, ...args));
      } catch {
        // Never forward provider errors containing recipients, credentials or links.
        throw Error(label + " email delivery failed.");
      }
    };
  } catch {
    throw Error(label + " email provider unavailable.");
  }
}

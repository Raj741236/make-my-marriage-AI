import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { fromIni } from "@aws-sdk/credential-providers";
import type { RecoveryMessage } from "./templates.ts";

const profile = "mmm-ses-dev";
const region = "ap-south-1";
const settings = {
  region,
  maxAttempts: 1,
  ignoreConfiguredEndpointUrls: true,
  requestHandler: {
    connectionTimeout: 3000,
    requestTimeout: 6000,
    throwOnRequestTimeout: true,
  },
};

export async function prepareSes(resolve = fromIni) {
  const expectedAccount = process.env.SES_EXPECTED_ACCOUNT_ID;
  if (
    !expectedAccount ||
    !/^\d{12}$/.test(expectedAccount) ||
    process.env.NODE_ENV !== "development" ||
    process.env.MMM_E2E === "1" ||
    process.env.AWS_PROFILE !== profile ||
    process.env.AWS_REGION !== region
  )
    throw Error("Invalid SES development configuration.");

  // Use the very same temporary credentials for identity verification and sending.
  const credentials = await resolve({ profile, clientConfig: settings })();
  if (!credentials.sessionToken) throw Error("Expected temporary credentials.");
  const sts = new STSClient({ ...settings, credentials });
  try {
    const { Account, Arn } = await sts.send(new GetCallerIdentityCommand({}));
    const roleAccount = Arn?.match(
      /^arn:aws:sts::(\d{12}):assumed-role\/MakeMyMarriage-SESDevSender\/[^/]+$/,
    )?.[1];
    if (Account !== expectedAccount || roleAccount !== expectedAccount)
      throw Error("Unexpected SES sender role.");
  } finally {
    sts.destroy();
  }
  return async ({ from, to, subject, text, html }: RecoveryMessage) => {
    const client = new SESv2Client({ ...settings, credentials });
    try {
      const content = (Data: string) => ({ Charset: "UTF-8", Data });
      const result = await client.send(
        new SendEmailCommand({
          FromEmailAddress: from,
          Destination: { ToAddresses: [to] },
          Content: {
            Simple: {
              Subject: content(subject),
              Body: { Text: content(text), Html: content(html) },
            },
          },
        }),
      );
      if (!result.MessageId) throw Error("Missing delivery acknowledgement.");
    } finally {
      client.destroy();
    }
  };
}

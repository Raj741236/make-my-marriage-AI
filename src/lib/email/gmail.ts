import nodemailer from "nodemailer";
import type { RecoveryMessage } from "./templates.ts";

export async function prepareGmail(address: string) {
  const pass = process.env.GMAIL_APP_PASSWORD?.replaceAll(" ", "");
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.MMM_E2E === "1" ||
    !address.endsWith("@gmail.com") ||
    !pass || pass.length !== 16
  ) {
    throw Error("Invalid Gmail development configuration.");
  }

  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: address, pass },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  await transport.verify();
  return async (message: RecoveryMessage) => {
    await transport.sendMail(message);
  };
}

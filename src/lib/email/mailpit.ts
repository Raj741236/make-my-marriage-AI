import nodemailer from "nodemailer";
import type { RecoveryMessage } from "./templates.ts";

export async function prepareMailpit() {
  const { SMTP_HOST = "127.0.0.1", SMTP_PORT = "1025" } = process.env;
  if (SMTP_HOST !== "127.0.0.1" || SMTP_PORT !== "1025")
    throw Error("Expected local Mailpit.");
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: 1025,
    secure: false,
    ignoreTLS: true,
    connectionTimeout: 3000,
    greetingTimeout: 3000,
    socketTimeout: 5000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  await transport.verify();
  return async (message: RecoveryMessage) => {
    await transport.sendMail(message);
  };
}

import nodemailer from "nodemailer";

function localSettings() {
  const {
    EMAIL_PROVIDER = "mailpit",
    SMTP_HOST = "127.0.0.1",
    SMTP_PORT = "1025",
    APP_URL = "http://localhost:3000",
  } = process.env;
  const origin = new URL(APP_URL);
  if (
    process.env.NODE_ENV === "production" ||
    EMAIL_PROVIDER !== "mailpit" ||
    SMTP_HOST !== "127.0.0.1" ||
    SMTP_PORT !== "1025" ||
    !["localhost", "127.0.0.1"].includes(origin.hostname) ||
    origin.origin !== APP_URL
  )
    throw Error("Expected a local Mailpit configuration.");
  return {
    origin: origin.origin,
    transport: nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure: false,
      ignoreTLS: true,
      connectionTimeout: 3000,
      greetingTimeout: 3000,
      socketTimeout: 5000,
      disableFileAccess: true,
      disableUrlAccess: true,
    }),
  };
}
export async function checkMailbox() {
  await localSettings().transport.verify();
}

export async function sendRecoveryMail(to: string, token?: string) {
  const { origin, transport } = localSettings();
  // Fragments stay out of HTTP request URLs and Next.js access logs.
  const link = token
    ? origin + "/reset-password#token=" + token
    : origin + "/login";
  const subject = token
    ? "Reset your Make My Marriage password"
    : "Your Make My Marriage password has changed";
  const message = token
    ? "Use the button below to choose a new password. This link expires in 15 minutes and can be used once. Only the latest link works."
    : "Your password was updated and your previous session has ended. Log in again with your new password.";
  const action = token ? "Reset password" : "Log in";
  const advice = token
    ? "If you didn’t request a reset, you can ignore this email."
    : "If this wasn’t you, request a password reset immediately.";
  await transport.sendMail({
    from:
      process.env.EMAIL_FROM ??
      "Make My Marriage <noreply@makemymarriage.test>",
    to,
    subject,
    text: [subject, message, action + ": " + link, advice].join("\n\n"),
    html: `<div style="background:#fcf9f4;padding:32px;font:16px/1.5 Arial,sans-serif;color:#1c1c19"><div style="max-width:520px;margin:auto"><strong style="color:#722f37">Make My Marriage</strong><h1 style="font-size:26px">${subject}</h1><p>${message}</p><p><a style="display:inline-block;background:#722f37;color:white;padding:12px 20px;border-radius:8px;text-decoration:none" href="${link}">${action}</a></p><p style="color:#534343">${advice}</p></div></div>`,
  });
}

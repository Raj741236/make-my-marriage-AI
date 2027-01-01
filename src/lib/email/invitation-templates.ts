import type { EmailMessage } from "./templates.ts";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function partnerMessage(
  origin: string,
  from: string,
  to: string,
  {
    inviteeName,
    inviterName,
    title,
    token,
  }: { inviteeName: string; inviterName: string; title: string; token: string },
): EmailMessage {
  const link = origin + "/invite#token=" + encodeURIComponent(token);
  const subject = "You’re invited to plan your wedding together!";
  const greeting = "Hi " + inviteeName + ",";
  const message =
    inviterName + " has invited you to join " + title + " as an admin.";
  const details =
    "You’ll be able to manage wedding details, invite family members and plan your celebration together.";
  const advice =
    "This single-use link expires in 7 days. Sign in or create an account with the email address that received this invitation.";
  const footer =
    "If you weren’t expecting this invitation, you can ignore this email.";
  return {
    from,
    to,
    subject,
    text: [
      subject,
      greeting,
      message,
      details,
      "Accept invitation: " + link,
      advice,
      footer,
    ].join("\n\n"),
    html: `<div style="background:#fcf9f4;padding:32px;font:16px/1.5 Arial,sans-serif;color:#1c1c19">
<div style="max-width:520px;margin:auto"><strong style="color:#722f37">Make My Marriage</strong>
<h1 style="color:#561922;font-size:26px">Plan your wedding together!</h1>
<p>${escapeHtml(greeting)}</p><p>${escapeHtml(message)}</p><p>${details}</p>
<p><a style="display:inline-block;background:#722f37;color:white;padding:12px 20px;border-radius:8px;text-decoration:none" href="${escapeHtml(link)}">Accept invitation</a></p>
<p>${advice}</p><p style="color:#534343">${footer}</p></div></div>`,
  };
}

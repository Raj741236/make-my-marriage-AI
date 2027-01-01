import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { prepareRecoveryMail } from "../src/lib/email/delivery.ts";

const sender = "Make My Marriage <sender@example.com>";
const recipient = "test@example.com";
const token = "x".repeat(43);
const config = {
  NODE_ENV: "development",
  MMM_E2E: "0",
  EMAIL_PROVIDER: "ses",
  EMAIL_FROM: sender,
  AWS_PROFILE: "mmm-ses-dev",
  SES_EXPECTED_ACCOUNT_ID: "123456789012",
  AWS_REGION: "ap-south-1",
  APP_URL: "http://localhost:3000",
};
const role =
  "arn:aws:sts::123456789012:assumed-role/MakeMyMarriage-SESDevSender/test";
const fake = {
  accessKeyId: "fixture",
  secretAccessKey: "fixture",
  sessionToken: "temporary",
};
function setup(t) {
  const before = process.env;
  process.env = { ...before, ...config };
  t.after(() => {
    process.env = before;
  });
  const resolve = t.mock.fn(() => async () => fake);
  const sts = t.mock.method(STSClient.prototype, "send", async () => ({
    Account: config.SES_EXPECTED_ACCOUNT_ID,
    Arn: role,
  }));
  const ses = t.mock.method(SESv2Client.prototype, "send", async () => ({
    MessageId: "accepted",
  }));
  const smtp = t.mock.method(nodemailer, "createTransport", () => ({
    verify: async () => {},
    sendMail: async () => {},
  }));
  return { resolve, sts, ses, smtp };
}

test("SES uses a verified temporary role, one recipient, UTF-8 and the same reset link in both bodies", async (t) => {
  const { resolve, sts, ses, smtp } = setup(t);
  const send = await prepareRecoveryMail(resolve);
  assert.equal(resolve.mock.calls[0].arguments[0].profile, config.AWS_PROFILE);
  assert.ok(sts.mock.calls[0].arguments[0] instanceof GetCallerIdentityCommand);
  await send(recipient, token);
  await send(recipient);
  assert.equal(smtp.mock.callCount(), 0);
  assert.equal(ses.mock.callCount(), 2);
  for (const [i, call] of ses.mock.calls.entries()) {
    const [cmd] = call.arguments;
    assert.ok(cmd instanceof SendEmailCommand);
    assert.equal(await call.this.config.region(), "ap-south-1");
    assert.equal(await call.this.config.maxAttempts(), 1);
    assert.equal(cmd.input.FromEmailAddress, sender);
    assert.deepEqual(cmd.input.Destination, { ToAddresses: [recipient] });
    const { Subject, Body } = cmd.input.Content.Simple;
    assert.match(Subject.Data, i === 0 ? /Reset your/ : /has changed/);
    for (const body of [Body.Text, Body.Html]) {
      assert.equal(body.Charset, "UTF-8");
      if (i === 0)
        assert.ok(
          body.Data.includes(config.APP_URL + "/reset-password#token=" + token),
        );
      else {
        assert.ok(body.Data.includes(config.APP_URL + "/login"));
        assert.ok(!body.Data.includes(token));
      }
    }
  }
});

test("Gmail authenticates one sender and sends to different recipients without AWS", async (t) => {
  const { resolve, smtp } = setup(t);
  Object.assign(process.env, {
    EMAIL_PROVIDER: "gmail",
    EMAIL_FROM: "Make My Marriage <sender@gmail.com>",
    GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
  });
  const send = await prepareRecoveryMail(resolve);
  const { host, port, secure, auth } = smtp.mock.calls[0].arguments[0];
  assert.equal(host, "smtp.gmail.com");
  assert.equal(port, 465);
  assert.equal(secure, true);
  assert.deepEqual(auth, { user: "sender@gmail.com", pass: "abcdefghijklmnop" });
  const sent = [];
  smtp.mock.calls[0].result.sendMail = async (message) => sent.push(message.to);
  await send(recipient, token);
  await send("second@example.org");
  assert.deepEqual(sent, [recipient, "second@example.org"]);
  assert.equal(resolve.mock.callCount(), 0);
});

test("Gmail requires an app password and stays off in automated browser tests and production", async (t) => {
  const { smtp } = setup(t);
  process.env.EMAIL_PROVIDER = "gmail";
  process.env.EMAIL_FROM = "sender@gmail.com";
  delete process.env.GMAIL_APP_PASSWORD;
  await assert.rejects(prepareRecoveryMail());
  process.env.GMAIL_APP_PASSWORD = "abcdefghijklmnop";
  process.env.MMM_E2E = "1";
  await assert.rejects(prepareRecoveryMail());
  process.env.MMM_E2E = "0";
  process.env.NODE_ENV = "production";
  await assert.rejects(prepareRecoveryMail());
  assert.equal(smtp.mock.callCount(), 0);
});

test("Mailpit is the local default and never resolves AWS credentials", async (t) => {
  const { resolve, smtp, ses } = setup(t);
  delete process.env.EMAIL_PROVIDER;
  delete process.env.SES_EXPECTED_ACCOUNT_ID;
  delete process.env.EMAIL_FROM;
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = "1025";
  const send = await prepareRecoveryMail(resolve);
  await send(recipient, token);
  assert.equal(smtp.mock.calls[0].arguments[0].host, "127.0.0.1");
  assert.equal(resolve.mock.callCount(), 0);
  assert.equal(ses.mock.callCount(), 0);
  process.env.SMTP_HOST = "smtp.example.com";
  await assert.rejects(prepareRecoveryMail(resolve));
});

test("invalid settings, production and browser tests cannot activate real SES", async (t) => {
  const { resolve, smtp, ses } = setup(t);
  for (const settings of [
    { APP_URL: "https://untrusted.example" },
    { EMAIL_PROVIDER: "typo" },
    { EMAIL_FROM: "x@example.com, y@example.com" },
    { EMAIL_FROM: "" },
    { EMAIL_FROM: "a@example.test" },
    { AWS_PROFILE: "mmm-admin" },
    { AWS_REGION: "us-east-1" },
    { SES_EXPECTED_ACCOUNT_ID: "12345678901" },
    { SES_EXPECTED_ACCOUNT_ID: "12345678901x" },
    { NODE_ENV: "test" },
    { NODE_ENV: "production" },
    { MMM_E2E: "1" },
  ]) {
    Object.assign(process.env, config, settings);
    await assert.rejects(prepareRecoveryMail(resolve));
  }
  Object.assign(process.env, config);
  delete process.env.SES_EXPECTED_ACCOUNT_ID;
  await assert.rejects(prepareRecoveryMail(resolve));
  assert.equal(resolve.mock.callCount(), 0);
  assert.equal(ses.mock.callCount(), 0);
  assert.equal(smtp.mock.callCount(), 0);
});

test("static, expired and unexpected role credentials fail without fallback or sensitive diagnostics", async (t) => {
  const { resolve, sts, ses, smtp } = setup(t);
  const safe = { message: "Recovery email provider unavailable." };
  await assert.rejects(
    prepareRecoveryMail(() => async () => ({
      ...fake,
      sessionToken: undefined,
    })),
    safe,
  );
  await assert.rejects(
    prepareRecoveryMail(() => async () => {
      throw Error("expired " + recipient);
    }),
    safe,
  );
  sts.mock.mockImplementation(async () => ({
    Account: config.SES_EXPECTED_ACCOUNT_ID,
    Arn: role.replace("MakeMyMarriage-SESDevSender", "Admin"),
  }));
  await assert.rejects(prepareRecoveryMail(resolve), safe);
  assert.equal(ses.mock.callCount(), 0);
  assert.equal(smtp.mock.callCount(), 0);
});

test("SES rejects the correct role in another account and inconsistent STS identities", async (t) => {
  const { resolve, sts, ses, smtp } = setup(t);
  const expected = config.SES_EXPECTED_ACCOUNT_ID;
  const other = "222222222222";
  const foreignRole = role.replace(expected, other);
  for (const identity of [
    { Account: other, Arn: foreignRole },
    { Account: expected, Arn: foreignRole },
    { Account: other, Arn: role },
    { Arn: role },
    { Account: expected },
  ]) {
    sts.mock.mockImplementation(async () => identity);
    await assert.rejects(prepareRecoveryMail(resolve), {
      message: "Recovery email provider unavailable.",
    });
  }
  assert.equal(ses.mock.callCount(), 0);
  assert.equal(smtp.mock.callCount(), 0);
});

test("rejections, throttling and missing acknowledgements fail closed without leaking delivery data", async (t) => {
  const { resolve, ses, smtp } = setup(t);
  const send = await prepareRecoveryMail(resolve);
  const safe = { message: "Recovery email delivery failed." };
  await assert.rejects(send("a@example.com,b@example.com", token), safe);
  for (const name of [
    "MessageRejected",
    "TooManyRequestsException",
    "ExpiredTokenException",
  ]) {
    ses.mock.mockImplementation(async () => {
      throw Object.assign(Error(recipient + token), { name });
    });
    await assert.rejects(send(recipient, token), safe);
  }
  ses.mock.mockImplementation(async () => ({}));
  await assert.rejects(send(recipient), safe);
  assert.equal(ses.mock.callCount(), 4);
  assert.equal(smtp.mock.callCount(), 0);
});

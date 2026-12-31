import assert from "node:assert/strict";
import { test } from "node:test";
import { loginSchema } from "../src/modules/auth/schemas/login.ts";

test("login preserves the registration password boundary without truncation", () => {
  const email = "test@example.com";
  const password = "a".repeat(128);
  assert.equal(loginSchema.parse({ email, password }).password, password);
  assert.equal(
    loginSchema.safeParse({ email, password: password + "b" }).success,
    false,
  );
});

test("login distinguishes missing credentials from malformed email", () => {
  const empty = loginSchema.safeParse({ email: "  ", password: "" });
  assert.equal(empty.success, false);
  assert.deepEqual(empty.error.flatten().fieldErrors, {
    email: ["Email address is required."],
    password: ["Password is required."],
  });
  const invalid = loginSchema.safeParse({ email: "person@", password: "x" });
  assert.equal(invalid.success, false);
  assert.equal(invalid.error.issues[0].message, "Enter a valid email address.");
});

test("login normalizes email and preserves nonempty passwords verbatim", () => {
  for (const password of ["x", " ", " PaSs word  "]) {
    assert.deepEqual(
      loginSchema.parse({ email: " Test@Example.COM ", password }),
      {
        email: "test@example.com",
        password,
      },
    );
  }
});

test("login enforces the shared 254-character email boundary after trimming", () => {
  const email =
    "a".repeat(64) +
    "@" +
    "b".repeat(63) +
    "." +
    "c".repeat(63) +
    "." +
    "d".repeat(57) +
    ".com";
  assert.equal(email.length, 254);
  assert.equal(
    loginSchema.parse({ email: " " + email + " ", password: "x" }).email,
    email,
  );
  const result = loginSchema.safeParse({ email: email + "a", password: "x" });
  assert.equal(result.success, false);
  assert.equal(
    result.error.issues[0].message,
    "Email address must be 254 characters or fewer.",
  );
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { verify } from "argon2";
import { POST } from "../app/api/v1/auth/register/route.ts";
import { connectDatabase } from "../src/lib/db.ts";
import { getUserModel } from "../src/modules/auth/models/user.model.ts";

// Explicitly opt in. Use only the dedicated test credentials, regardless of shell settings.
test("registration route over loopback HTTP with isolated Atlas fixtures", async (t) => {
  const { MONGODB_URI } = parseEnv(readFileSync(".env.test.local", "utf8"));
  const target = URL.parse(MONGODB_URI);
  if (
    target?.pathname !== "/mmm_test" ||
    target.username !== "mmm_test_user" ||
    target.searchParams.has("dbName")
  )
    throw Error("Expected dedicated mmm_test credentials");
  process.env.NODE_ENV = "test";
  process.env.MONGODB_URI = MONGODB_URI;
  process.env.TRUST_PROXY = "false";
  const db = await connectDatabase();
  t.after(async () => {
    await db.close();
  });
  assert.equal(db.name, "mmm_test");
  const User = getUserModel(db);
  const key = randomUUID();
  const email = key + "@example.com";
  const race = "race-" + email;
  const fixtures = { normalizedEmail: { $in: [email, race] } };
  assert.equal(await User.countDocuments(fixtures), 0);
  let origin;
  const server = createServer(async (req, res) => {
    const response = await POST(
      new Request(origin + req.url, {
        method: "POST",
        headers: req.headers,
        body: req,
        duplex: "half",
      }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  });
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  origin = "http://127.0.0.1:" + server.address().port;
  process.env.APP_ORIGINS = origin;
  const password = randomUUID();
  const submit = (address) =>
    fetch(origin + "/api/v1/auth/register", {
      method: "POST",
      headers: {
        origin,
        "x-mmm-request": "1",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: " Sample Planner ",
        email: address,
        password,
      }),
    });
  try {
    const first = await submit(email);
    assert.equal(first.status, 201);
    const payload = await first.json();
    const saved = await User.findOne({ normalizedEmail: email })
      .select("+passwordHash")
      .orFail();
    assert.deepEqual(payload.data, {
      id: saved.id,
      name: "Sample Planner",
      email,
    });
    assert(await verify(saved.passwordHash, password));
    assert.equal((await submit(email)).status, 409);
    const duplicate = await submit(email.toUpperCase());
    assert.equal(duplicate.status, 409);
    assert.equal(
      (await duplicate.json()).error.code,
      "EMAIL_ALREADY_REGISTERED",
    );
    const pair = await Promise.all([submit(race), submit(race.toUpperCase())]);
    assert.deepEqual(pair.map((r) => r.status).sort(), [201, 409]);
    assert.equal(await User.countDocuments(fixtures), 2);
    assert.equal((await submit(email)).status, 429);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await User.deleteMany(fixtures);
    assert.equal(await User.countDocuments(fixtures), 0);
  }
});

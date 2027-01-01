import assert from "node:assert/strict";
import { test } from "node:test";
import { hash, verify } from "argon2";
import mongoose from "mongoose";
import { getUserModel } from "../src/modules/auth/models/user.model.ts";
import { sessionModel } from "../src/modules/auth/models/session.model.ts";
import {
  registerUser,
  changePassword,
} from "../src/modules/auth/services/credentials.ts";

// Run real model middleware without connecting to Atlas.
const connection = mongoose.createConnection();
const User = getUserModel(connection);
const input = {
  name: " Test User ",
  email: " Example@Example.com ",
  password: "sample registration password",
};

test("development reload replaces pre-version auth models only once", async (t) => {
  const db = mongoose.createConnection();
  const previous = process.env.NODE_ENV;
  t.after(async () => {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
    await db.close();
  });
  process.env.NODE_ENV = "development";
  t.mock.method(mongoose.Model, "init", async function () {
    return this;
  });
  db.model("User", new mongoose.Schema({ name: String }));
  db.model("Session", new mongoose.Schema({ userId: String }));
  const CurrentUser = getUserModel(db);
  const CurrentSession = await sessionModel(db);
  assert.equal(new CurrentUser().credentialVersion, 0);
  assert.ok(CurrentSession.schema.path("credentialVersion").isRequired);
  assert.equal(getUserModel(db), CurrentUser);
  assert.equal(await sessionModel(db), CurrentSession);
});

test("model applies the shared Unicode and email boundaries on direct writes", async () => {
  const passwordHash = await hash(input.password);
  const letter = String.fromCodePoint(0x10400);
  const domain =
    "@" + "b".repeat(63) + "." + "c".repeat(63) + "." + "d".repeat(57) + ".com";
  const email = "a".repeat(64) + domain;
  assert.equal(email.length, 254);
  const doc = new User({ name: letter.repeat(100), email, passwordHash });
  await doc.validate();
  for (const name of [letter, letter.repeat(101)]) {
    await assert.rejects(
      new User({ name, email, passwordHash }).validate(),
      (e) => Boolean(e.errors?.name),
    );
  }
  await assert.rejects(
    new User({ name: input.name, email: email + "a", passwordHash }).validate(),
    (e) => Boolean(e.errors?.email),
  );
});

test("profile updates always run validators, even with an explicit override", async (t) => {
  for (const op of ["updateOne", "updateMany", "findOneAndUpdate"]) {
    const driver = t.mock.method(User.collection, op, async () => null);
    for (const update of [
      { $set: { name: "A" } },
      { $unset: { name: 1 } },
      { name: "x".repeat(101) },
    ]) {
      await assert.rejects(
        User[op]({}, update, { runValidators: false }).exec(),
        mongoose.Error.ValidationError,
      );
    }
    for (const update of [
      { $set: { passwordHash: "invalid" } },
      { passwordHash: "invalid" },
      { $unset: { passwordHash: 1 } },
      { $rename: { name: "passwordHash" } },
      { $set: { normalizedEmail: "x@example.com" } },
      { $inc: { name: 1 } },
    ]) {
      await assert.rejects(User[op]({}, update).exec(), /Only profile/);
    }
    await assert.rejects(
      User[op]({}, [{ $set: { passwordHash: "invalid" } }], {
        updatePipeline: true,
      }).exec(),
      /profile update/,
    );
    await assert.rejects(
      User[op]({}, { $set: { name: "Valid name" } }, { upsert: true }).exec(),
      /upserts/,
    );
    assert.equal(driver.mock.callCount(), 0);
    await User[op]({}, { $set: { name: "Valid name" } }).exec();
    assert.equal(driver.mock.callCount(), 1);
  }
});

test("replacement and batch writes cannot bypass the user schema", async (t) => {
  for (const op of [
    "replaceOne",
    "findOneAndReplace",
    "bulkWrite",
    "insertMany",
  ]) {
    const driver = t.mock.method(User.collection, op, async () => null);
    const args =
      op === "bulkWrite"
        ? [
            [
              {
                updateOne: {
                  filter: {},
                  update: { $set: { name: "Example" } },
                  upsert: true,
                },
              },
            ],
          ]
        : op === "insertMany"
          ? [[input]]
          : [{}, input];
    await assert.rejects(async () => User[op](...args), /unsupported/);
    assert.equal(driver.mock.callCount(), 0);
  }
});

test("invalid encoded credentials never reach insertOne", async (t) => {
  const driver = t.mock.method(User.collection, "insertOne", async () => ({}));
  const good = await hash(input.password);
  for (const passwordHash of [
    "plaintext",
    good.replace("argon2id", "argon2i"),
    good.replace("v=19", "v=16"),
    good.replace("m=65536", "m=0"),
    good.replace("t=3", "t=0"),
    good.replace("p=4", "p=0"),
    good.replace("m=65536", "m=99999999999"),
    good.replace(good.split("$")[4], "short"),
    good.slice(0, -1),
    good.slice(0, -1) + "!",
    good.slice(0, -1) + "B",
    good + "=",
  ]) {
    await assert.rejects(
      User.create({ name: input.name, email: input.email, passwordHash }),
      (e) => Boolean(e.errors?.passwordHash),
    );
  }
  assert.equal(driver.mock.callCount(), 0);
});

test("registration and password change persist only library-generated credentials", async (t) => {
  t.mock.method(User, "init", async () => User);
  const insert = t.mock.method(User.collection, "insertOne", async () => ({
    acknowledged: true,
  }));
  const update = t.mock.method(User.collection, "updateOne", async () => ({
    matchedCount: 1,
  }));
  const result = await registerUser(connection, {
    ...input,
    normalizedEmail: "wrong",
    passwordHash: "untrusted",
  });
  const [record] = insert.mock.calls[0].arguments;
  assert.equal(record.normalizedEmail, "example@example.com");
  assert.deepEqual(result, {
    id: record._id.toString(),
    email: record.normalizedEmail,
    name: "Test User",
  });
  assert(!("password" in record));
  assert(await verify(record.passwordHash, input.password));
  assert(
    User.schema
      .indexes()
      .some(([keys, options]) => keys.normalizedEmail === 1 && options.unique),
  );
  const user = User.hydrate(record);
  await assert.rejects(changePassword(user, "short"));
  assert.equal(update.mock.callCount(), 0);
  const next = "another sample password";
  await changePassword(user, next);
  const changes = update.mock.calls[0].arguments[1].$set;
  assert(changes.passwordChangedAt instanceof Date);
  assert.equal(record.credentialVersion, 0);
  assert.equal(update.mock.calls[0].arguments[1].$inc.credentialVersion, 1);
  assert(await verify(changes.passwordHash, next));
  assert(!("passwordHash" in user.toJSON()));
});

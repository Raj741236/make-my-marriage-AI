import { randomUUID } from "node:crypto";
import { test as base, expect } from "@playwright/test";
import mongoose from "mongoose";
import { verify } from "argon2";
import { testUri } from "../database";
import { guardRegistration } from "../registration-requests";

type Accounts = {
  email: string;
  corrected: string;
  password: string;
  registration: Awaited<ReturnType<typeof guardRegistration>>;
  verifyCreated: (email: string) => Promise<string>;
  count: (email: string) => Promise<number>;
};

export const test = base.extend<{
  accounts: Accounts;
  loseFirstResponse: boolean;
}>({
  loseFirstResponse: [false, { option: true }],
  accounts: async ({ page, loseFirstResponse }, runTest) => {
    const db = await mongoose
      .createConnection(testUri(), {
        serverSelectionTimeoutMS: 10000,
        autoIndex: false,
      })
      .asPromise();
    try {
      expect(db.name).toBe("mmm_test");
      const users = db.collection("users");
      const email = "planner-" + randomUUID() + "@example.com";
      const corrected = "corrected-" + email;
      const password = randomUUID();
      const filter = { normalizedEmail: { $in: [email, corrected] } };
      expect(await users.countDocuments(filter)).toBe(0);
      const registration = await guardRegistration(page, loseFirstResponse);
      const count = (address: string) =>
        users.countDocuments({ normalizedEmail: address });
      async function verifyCreated(address: string) {
        expect(registration.status).toBe(201);
        expect(await count(address)).toBe(1);
        const saved = await users.findOne({ normalizedEmail: address });
        if (!saved) throw Error("Registration did not persist a test user");
        expect(Object.keys(saved).sort()).toEqual(
          [
            "_id",
            "__v",
            "name",
            "email",
            "normalizedEmail",
            "passwordHash",
            "credentialVersion",
            "createdAt",
            "updatedAt",
          ].sort(),
        );
        expect(saved._id).toBeInstanceOf(mongoose.Types.ObjectId);
        expect(saved.name).toBe("Sample Planner");
        expect(saved.email).toBe(address);
        expect(saved.normalizedEmail).toBe(address);
        expect(saved.credentialVersion).toBe(0);
        expect(saved.createdAt).toBeInstanceOf(Date);
        expect(saved.updatedAt).toBeInstanceOf(Date);
        expect(saved.updatedAt.getTime()).toBeGreaterThanOrEqual(
          saved.createdAt.getTime(),
        );
        expect(JSON.stringify(saved).includes(password)).toBe(false);
        expect(saved.passwordHash.startsWith("$argon2id$")).toBe(true);
        expect(await verify(saved.passwordHash, password)).toBe(true);
        const id = saved._id.toString();
        const body = registration.body as {
          success: boolean;
          data: Record<string, unknown>;
        };
        expect(Object.keys(body).sort()).toEqual(["data", "success"]);
        expect(body.success).toBe(true);
        expect(Object.keys(body.data).sort()).toEqual(["email", "id", "name"]);
        expect(body.data).toEqual({
          id,
          name: "Sample Planner",
          email: address,
        });
        return id;
      }
      try {
        await runTest({
          email,
          corrected,
          password,
          registration,
          verifyCreated,
          count,
        });
      } finally {
        try {
          await registration.drain();
        } finally {
          const ids = await users.distinct("_id", filter);
          if (ids.length)
            await db
              .collection("sessions")
              .deleteMany({ userId: { $in: ids } });
          await users.deleteMany(filter);
          expect(await users.countDocuments(filter)).toBe(0);
        }
      }
    } finally {
      await db.close();
    }
  },
});

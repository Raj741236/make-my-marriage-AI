import { z } from "zod";
import {
  accountEmail,
  accountName,
} from "../../auth/schemas/account-fields.ts";

export const inviteeSchema = z.strictObject({
  inviteeName: accountName,
  email: accountEmail,
});

export const invitationLifetimeMs = 7 * 24 * 60 * 60 * 1000;
export const deliveryTimeoutMs = 5 * 60 * 1000;
export const invitationVersion = z.strictObject({
  tokenVersion: z.int().positive(),
});
export const invitationStatuses = [
  "invited",
  "pending_approval",
  "approved",
  "rejected",
  "canceled",
  "expired",
] as const;
export const invitationFilter = z.enum(invitationStatuses);
export const invitationToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

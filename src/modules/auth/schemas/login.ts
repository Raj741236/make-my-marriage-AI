import { z } from "zod";
import { accountEmail } from "./account-fields.ts";

export const passwordRequiredError = "Password is required.";
export const passwordLengthError = "Password must be 128 characters or fewer.";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .pipe(accountEmail),
  // Existing credentials must be submitted exactly as entered.
  password: z
    .string()
    .min(1, passwordRequiredError)
    .max(128, passwordLengthError),
});

export type LoginFields = z.infer<typeof loginSchema>;

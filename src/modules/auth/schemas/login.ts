import { z } from "zod";
import { accountEmail } from "./account-fields.ts";

export const passwordRequiredError = "Password is required.";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .pipe(accountEmail),
  // Existing credentials must be submitted exactly as entered.
  password: z.string().min(1, passwordRequiredError),
});

export type LoginFields = z.infer<typeof loginSchema>;

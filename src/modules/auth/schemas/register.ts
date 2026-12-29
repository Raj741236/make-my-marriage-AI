import { z } from "zod";
import { accountName, accountEmail } from "./account-fields.ts";

export const passwordHint = "Use 12–128 characters.";
export const registerSchema = z.object({
  name: accountName,
  email: accountEmail,
  password: z.string().min(12, passwordHint).max(128, passwordHint),
});

export const registerFormSchema = registerSchema
  .extend({
    confirmPassword: z.string().min(1, "Confirm your password."),
    accepted: z
      .boolean()
      .refine(
        (value) => value,
        "Please acknowledge the draft terms and privacy policy.",
      ),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });
export type RegistrationFields = z.infer<typeof registerFormSchema>;

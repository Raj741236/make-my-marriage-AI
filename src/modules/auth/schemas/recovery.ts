import { z } from "zod";
import { accountEmail } from "./account-fields.ts";
import { registerSchema } from "./register.ts";

export const forgotSchema = z.object({ email: accountEmail }).strict();
export const linkSchema = z
  .object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })
  .strict();
export const resetSchema = linkSchema.extend({
  newPassword: registerSchema.shape.password,
});
export const resetFormSchema = z
  .object({
    newPassword: registerSchema.shape.password,
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((v) => v.confirmPassword === v.newPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

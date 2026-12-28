import { z } from "zod";

export const passwordHint = "Use 12–128 characters.";
export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter at least 2 characters for your full name.")
    .max(100, "Full name must be 100 characters or fewer."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Email address must be 254 characters or fewer.")
    .pipe(z.email("Enter a valid email address.")),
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

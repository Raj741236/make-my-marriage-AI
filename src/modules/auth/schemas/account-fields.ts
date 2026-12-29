import { z } from "zod";

// Count Unicode code points consistently, including supplementary characters.
export const accountName = z
  .string()
  .trim()
  .superRefine((name, context) => {
    const length = Array.from(name).length;
    if (length < 2 || length > 100) {
      context.addIssue({
        code: "custom",
        message:
          length < 2
            ? "Enter at least 2 characters for your full name."
            : "Full name must be 100 characters or fewer.",
      });
    }
  });

export const emailLengthError =
  "Email address must be 254 characters or fewer.";

export const accountEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, emailLengthError)
  .pipe(z.email("Enter a valid email address."));

import { z } from "zod";

export const states = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];
export const traditions = {
  telugu: "Telugu",
  kannada: "Kannada",
  tamil: "Tamil",
  north_indian: "North Indian",
  muslim: "Muslim",
  christian: "Christian",
};
const name = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(100, "Use at most 100 characters.");
export const weddingSchema = z.strictObject({
  brideName: name,
  groomName: name,
  title: z
    .string()
    .trim()
    .min(1, "Enter a wedding title.")
    .max(220, "Use at most 220 characters."),
  weddingDate: z.iso.date("Choose a valid wedding date."),
  location: z.strictObject({
    country: z.literal("India"),
    state: z
      .string()
      .refine(
        (value) => states.includes(value),
        "Choose a state or union territory.",
      ),
    city: z
      .string()
      .trim()
      .min(1, "Enter a city.")
      .max(100, "Use at most 100 characters."),
  }),
  traditionCode: z
    .string()
    .refine(
      (value) => Object.hasOwn(traditions, value),
      "Choose a wedding tradition.",
    ),
  timezone: z.literal("Asia/Kolkata"),
});
export type Wedding = z.infer<typeof weddingSchema>;

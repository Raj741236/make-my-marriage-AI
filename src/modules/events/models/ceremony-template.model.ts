import { Schema } from "mongoose";
import { traditions } from "../../wedding/schemas/wedding.ts";
import { ceremonyCode } from "../schemas/event.ts";
const positive = {
  type: Number,
  min: 1,
  validate: Number.isSafeInteger,
} as const;
const name = {
  type: String,
  trim: true,
  required: true,
  maxLength: 100,
} as const;
const ceremony = new Schema(
  {
    code: { type: String, required: true, match: ceremonyCode },
    name,
    displayOrder: { ...positive, required: true },
    defaultDurationMinutes: positive,
  },
  { _id: false, strict: "throw" },
);
export const ceremonyTemplateSchema = new Schema(
  {
    traditionCode: {
      type: String,
      required: true,
      immutable: true,
      unique: true,
      enum: Object.keys(traditions),
    },
    name,
    description: { type: String, trim: true, maxLength: 1500 },
    ceremonies: {
      type: [ceremony],
      required: true,
      validate: {
        validator: (items: { code: string; displayOrder: number }[]) =>
          items.length > 0 &&
          items.length <= 50 &&
          new Set(items.map((i) => i.code)).size === items.length &&
          new Set(items.map((i) => i.displayOrder)).size === items.length,
        message:
          "Provide 1–50 ceremonies with unique codes and display positions.",
      },
    },
    isActive: { type: Boolean, required: true, default: true },
    version: { ...positive, required: true, default: 1 },
  },
  {
    collection: "ceremony_templates",
    timestamps: true,
    strict: "throw",
    versionKey: false,
  },
);

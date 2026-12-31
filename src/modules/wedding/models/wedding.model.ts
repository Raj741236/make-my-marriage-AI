import { Schema } from "mongoose";
import { states, traditions, weddingSchema } from "../schemas/wedding.ts";

const name = {
  type: String,
  required: true,
  trim: true,
  maxLength: 100,
} as const;
export const weddingModelSchema = new Schema(
  {
    title: { ...name, maxLength: 220 },
    brideName: name,
    groomName: name,
    weddingDate: {
      type: String,
      required: true,
      validate: (value: string) =>
        weddingSchema.shape.weddingDate.safeParse(value).success,
    },
    timezone: { type: String, required: true, default: "Asia/Kolkata" },
    traditionCode: {
      type: String,
      required: true,
      enum: Object.keys(traditions),
    },
    location: {
      country: { type: String, required: true, default: "India" },
      state: { type: String, required: true, enum: states },
      city: name,
    },
    createdByUserId: { type: Schema.Types.ObjectId, required: true },
    lifecycle: {
      state: {
        type: String,
        required: true,
        enum: [
          "active",
          "completed",
          "archived",
          "pending_deletion",
          "purging",
        ],
        default: "active",
      },
      archiveExpiresAt: Date,
      version: { type: Number, default: 1 },
    },
    externalAccess: {
      guestEnabled: { type: Boolean, default: false },
      photographerEnabled: { type: Boolean, default: false },
      version: { type: Number, default: 1 },
    },
    galleryQuota: {
      acceptedCount: { type: Number, min: 0, default: 0 },
      reservedCount: { type: Number, min: 0, default: 0 },
    },
    automaticRemindersEnabled: { type: Boolean, default: true },
    mutationSeq: { type: Number, default: 0 },
  },
  { collection: "weddings", timestamps: true, strict: "throw" },
);

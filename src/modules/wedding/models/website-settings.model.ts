import { randomUUID } from "node:crypto";
import { Schema } from "mongoose";

export const websiteSettingsSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true, unique: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      default: () => "wedding-" + randomUUID(),
      match: /^[a-z0-9-]+$/,
    },
    templateKey: { type: String, default: "traditional", required: true },
    theme: { type: Map, of: String, default: () => ({}) },
    content: { type: Map, of: String, default: () => ({}) },
    sections: { type: Map, of: Boolean, default: () => ({}) },
    publicEventIds: { type: [Schema.Types.ObjectId], default: [] },
    publishStatus: {
      type: String,
      enum: ["unpublished", "published"],
      default: "unpublished",
      required: true,
    },
    version: { type: Number, default: 1 },
  },
  {
    collection: "website_settings",
    timestamps: true,
    strict: "throw",
    minimize: false,
  },
);

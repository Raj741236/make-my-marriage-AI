import { Schema } from "mongoose";
import {
  ceremonyCode,
  eventName,
  eventStatuses,
  validateSchedule,
} from "../schemas/event.ts";
import { weddingSchema } from "../../wedding/schemas/wedding.ts";
const id = Schema.Types.ObjectId;
const coordinate = (min: number, max: number) => ({
  type: Number,
  required: true,
  min,
  max,
});
const coordinates = new Schema(
  { latitude: coordinate(-90, 90), longitude: coordinate(-180, 180) },
  { _id: false, strict: "throw" },
);
const text = (maxLength: number) => ({ type: String, trim: true, maxLength });
export const eventSchema = new Schema(
  {
    weddingId: { type: id, required: true, immutable: true },
    templateId: { type: id, immutable: true },
    templateCeremonyCode: {
      type: String,
      match: ceremonyCode,
      immutable: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      validate: (value: string) => eventName.safeParse(value).success,
    },
    description: text(1500),
    startAt: Date,
    endAt: Date,
    timezone: {
      type: String,
      required: true,
      enum: [weddingSchema.shape.timezone.value],
    },
    venue: {
      name: text(150),
      address: text(400),
      city: text(100),
      state: text(100),
      postalCode: text(12),
      mapCoordinates: coordinates,
    },
    dressCode: text(150),
    bannerMediaId: id,
    rsvpDeadlineAt: Date,
    status: {
      type: String,
      enum: eventStatuses,
      required: true,
      default: "draft",
    },
    canceledAt: Date,
    createdByUserId: { type: id, required: true, immutable: true },
    updatedByUserId: id,
  },
  {
    collection: "events",
    timestamps: true,
    strict: "throw",
    versionKey: "version",
    optimisticConcurrency: true,
  },
);
eventSchema.index({ weddingId: 1, startAt: 1 });
eventSchema.index({ weddingId: 1, status: 1, startAt: 1 });
eventSchema.pre("validate", function () {
  if (Boolean(this.templateId) !== Boolean(this.templateCeremonyCode))
    this.invalidate(
      "templateCeremonyCode",
      "Provide both template references or neither.",
    );
  if ((this.status === "canceled") !== Boolean(this.canceledAt))
    this.invalidate(
      "canceledAt",
      "Only canceled events require a cancellation timestamp.",
    );
  const errors = validateSchedule(
    this.startAt,
    this.endAt,
    this.rsvpDeadlineAt,
    this.status !== "draft",
  );
  for (const [field, message] of Object.entries(errors))
    this.invalidate(field, message);
});
// A projected-out value is unknown, even when the field is optional.
const saveFields = [
  "startAt",
  "endAt",
  "rsvpDeadlineAt",
  "status",
  "canceledAt",
  "templateId",
  "templateCeremonyCode",
  "version",
];
eventSchema.pre("save", function (options) {
  if (!this.isNew && saveFields.some((field) => !this.isSelected(field))) {
    throw new Error("Reload the complete event before saving.");
  }
  if (options?.validateBeforeSave === false || options?.validateModifiedOnly) {
    throw new Error("Event saves require full validation.");
  }
});

// Query and bulk updates bypass document validation and version checks.
eventSchema.pre("bulkWrite", function (operations) {
  if (
    operations.some(
      (op) => "updateOne" in op || "updateMany" in op || "replaceOne" in op,
    )
  ) {
    throw new Error("Use document.save() for event changes.");
  }
});
eventSchema.pre(
  [
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "replaceOne",
    "findOneAndReplace",
  ],
  function () {
    throw new Error("Use document.save() for event changes.");
  },
);

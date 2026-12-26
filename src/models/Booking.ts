import { Schema, model, InferSchemaType } from "mongoose";

const bookingSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    hour: { type: Number, required: true, min: 10, max: 23 },
    startAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// The database enforces one booking per pitch and hour, even for simultaneous requests.
bookingSchema.index({ date: 1, hour: 1 }, { unique: true });
bookingSchema.index({ userId: 1, startAt: 1 });
bookingSchema.index({ startAt: 1 });

export type BookingDocument = InferSchemaType<typeof bookingSchema>;
export const Booking = model("Booking", bookingSchema);

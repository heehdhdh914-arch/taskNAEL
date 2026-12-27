import { Schema, model, InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: function (): boolean {
        return !this.googleSub;
      },
      select: false,
    },
    avatarUrl: { type: String, default: null },
    sessionVersion: { type: Number, default: 0 },
    bookingRevision: Number,
    googleSub: { type: String, unique: true, sparse: true, immutable: true },
    role: { type: String, enum: ["user", "admin"], default: "user" },
  },
  { timestamps: true },
);

export type UserDocument = InferSchemaType<typeof userSchema>;
export const User = model("User", userSchema);

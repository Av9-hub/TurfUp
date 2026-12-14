import mongoose from "mongoose";
const { Schema } = mongoose;
import { string, options } from "./fields.js";
export const User = mongoose.model(
  "User",
  new Schema(
    {
      name: string,
      email: { ...string, unique: true },
      passwordHash: { ...string, select: false },
      isOwner: { type: Boolean, default: false },
    },
    options,
  ),
);

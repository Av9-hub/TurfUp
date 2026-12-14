import mongoose from "mongoose";
const { Schema } = mongoose;
import { location, ref, string, money, time, options } from "./fields.js";
export const Turf = mongoose.model(
  "Turf",
  new Schema(
    {
      ...location,
      ownerId: { ...ref("User"), index: true },
      sport: string,
      description: String,
      imageUrl: String,
      pricePerHour: { ...money, immutable: false },
      openingTime: time,
      closingTime: time,
      isActive: { type: Boolean, default: true },
      revision: { type: Number, default: 0 },
    },
    options,
  ),
);

import mongoose from "mongoose";
const { Schema } = mongoose;
import { string, required, ref, location, money, options } from "./fields.js";
const booking = new Schema(
  {
    bookingGroupId: { ...string, index: true },
    position: required(Number),
    operatingDate: string,
    userId: ref("User"),
    turfId: ref("Turf"),
    turfSnapshot: location,
    startTime: { ...required(Date), validate: (d) => +d % 3600000 === 1800000 },
    endTime: {
      ...required(Date),
      validate: function (d) {
        return d - this.startTime === 3600000;
      },
    },
    bookedPrice: money,
    status: {
      type: String,
      enum: ["confirmed", "cancelled"],
      default: "confirmed",
    },
    refundAmount: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },
    refundReason: String,
    rainProbability: { type: Number, min: 0, max: 100 },
    forecastFetchedAt: Date,
    cancelledAt: Date,
  },
  options,
);
booking.index(
  { turfId: 1, startTime: 1 },
  { unique: true, partialFilterExpression: { status: "confirmed" } },
);
booking.index({ userId: 1, startTime: -1 });
booking.index({ bookingGroupId: 1, position: 1 }, { unique: true });
export const Booking = mongoose.model("Booking", booking);

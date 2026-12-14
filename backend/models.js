import mongoose from "mongoose";
import { timePattern } from "./rules.js";
const { Schema } = mongoose;
const required = (type) => ({ type, required: true });
const string = required(String);
const ref = (model) => ({
  ...required(Schema.Types.ObjectId),
  ref: model,
  immutable: true,
});
const money = {
  ...required(Number),
  min: 1,
  validate: Number.isSafeInteger,
  immutable: true,
};
const location = {
  name: string,
  address: string,
  latitude: { ...required(Number), min: -90, max: 90 },
  longitude: { ...required(Number), min: -180, max: 180 },
};
const time = { ...string, match: timePattern };
const options = { timestamps: true, versionKey: false };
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
export async function connect(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid")
    throw Error("Replica set required");
  for (const model of [User, Turf, Booking]) await model.init();
}

import mongoose from "mongoose";
import { User } from "./models/User.js";
import { Turf } from "./models/Turf.js";
import { Booking } from "./models/Booking.js";
export { User, Turf, Booking };
export async function connect(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid")
    throw Error("Replica set required");
  for (const model of [User, Turf, Booking]) await model.init();
}

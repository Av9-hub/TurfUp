import mongoose from "mongoose";
import { Booking, Turf } from "../models.js";
import { check } from "../services/rules.js";
import {
  group,
  sum,
  reserve,
  own,
  cancellation,
} from "../services/bookings.js";
const selection = (req) => ({
  userId: req.user.id,
  groupId: req.params.groupId,
  body: req.body,
});
export function bookingController(weather) {
  return {
    async create(req, res) {
      res.json(await reserve(req.user.id, req.body, weather));
    },
    async mine(req, res) {
      const rows = await Booking.find({ userId: req.user.id })
        .sort("startTime")
        .lean();
      const groups = group(rows).reverse();
      await Promise.all(
        groups.map(async ({ slots }) => {
          const future = slots.filter(
            (s) => s.status === "confirmed" && s.startTime > Date.now(),
          );
          if (!future.length) return;
          const forecast = await weather(
            future[0].turfSnapshot,
            future[0].startTime,
          );
          for (const s of future) s.rain = forecast.at(s.startTime);
        }),
      );
      res.json(groups);
    },
    async details(req, res) {
      res.json(group(await own(selection(req)))[0]);
    },
    async preview(req, res) {
      res.json(await cancellation(selection(req), weather, false));
    },
    async cancel(req, res) {
      res.json(await cancellation(selection(req), weather, true));
    },
    async report(req, res) {
      const filter = { ownerId: req.user.id };
      if (req.query.turfId !== undefined) {
        check(mongoose.isObjectIdOrHexString(req.query.turfId));
        filter._id = req.query.turfId;
      }
      const ids = await Turf.distinct("_id", filter);
      const rows = await Booking.find({ turfId: { $in: ids } })
        .populate("userId", "name -_id")
        .sort("startTime")
        .lean();
      if (req.path.endsWith("/stats")) {
        const gross = sum(rows, "bookedPrice"),
          refunds = sum(rows, "refundAmount");
        return res.json({ gross, refunds, net: gross - refunds });
      }
      res.json(group(rows).reverse());
    },
  };
}

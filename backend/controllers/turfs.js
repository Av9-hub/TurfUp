import { Turf, Booking } from "../models.js";
import { transaction } from "../services/transaction.js";
import { check, field, listing, grid, hour } from "../services/rules.js";
async function getTurf(filter) {
  const t = await Turf.findOne(filter);
  check(t, "Turf unavailable", 404, "NOT_FOUND");
  return t;
}
export function turfController({ geocode, weather }) {
  return {
    async list(req, res) {
      const search = field(req.query.search ?? "", 120, 0).replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&",
      );
      const filter = { isActive: true };
      if (search)
        filter.$or = ["name", "sport", "address"].map((k) => ({
          [k]: new RegExp(search, "i"),
        }));
      res.json(await Turf.find(filter).sort("-createdAt"));
    },
    async mine(req, res) {
      res.json(await Turf.find({ ownerId: req.user.id }).sort("-createdAt"));
    },
    async create(req, res) {
      const data = listing(req.body);
      res.status(201).json(
        await Turf.create({
          ...data,
          ...(await geocode(data.address)),
          ownerId: req.user.id,
        }),
      );
    },
    async details(req, res) {
      res.json(
        await getTurf({
          _id: req.params.id,
          $or: [{ isActive: true }, { ownerId: req.user?.id ?? null }],
        }),
      );
    },
    async edit(req, res) {
      const t = await getTurf({ _id: req.params.id, ownerId: req.user.id });
      let data;
      if (req.path.endsWith("/status")) {
        check(typeof req.body.isActive === "boolean");
        data = { isActive: req.body.isActive };
      } else {
        data = listing({
          ...t.toObject(),
          pricePerHour: t.pricePerHour / 100,
          ...req.body,
        });
      }
      const moving = data.address !== undefined && data.address !== t.address;
      if (moving) Object.assign(data, await geocode(data.address));
      res.json(
        await transaction(async (session) => {
          const updated = await Turf.findOneAndUpdate(
            { _id: t.id, ownerId: req.user.id, revision: t.revision },
            { $set: data, $inc: { revision: 1 } },
            { session, returnDocument: "after", runValidators: true },
          );
          check(updated, "Listing changed. Reload and retry.", 409, "STALE");
          if (moving)
            check(
              !(await Booking.exists({
                turfId: t.id,
                status: "confirmed",
                endTime: { $gt: new Date() },
              }).session(session)),
              "Cannot move a turf with upcoming or ongoing bookings",
              409,
              "RESERVED",
            );
          return updated;
        }),
      );
    },
    async slots(req, res) {
      const turf = await getTurf({ _id: req.params.id, isActive: true });
      const times = grid(turf, req.query.date);
      const forecast = await weather(turf, times[0]);
      const busy = await Booking.distinct("startTime", {
        turfId: turf.id,
        status: "confirmed",
        startTime: { $in: times.map((t) => new Date(t)) },
      });
      res.json({
        turf,
        slots: times.map((t) => ({
          startTime: new Date(t),
          endTime: new Date(t + hour),
          rain: forecast.at(t),
          status:
            t <= Date.now()
              ? "expired"
              : busy.some((d) => +d === t)
                ? "booked"
                : "free",
        })),
      });
    },
  };
}

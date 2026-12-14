import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { Booking, Turf } from "./models.js";
import { grid, hour, check, refund } from "./rules.js";

export async function transaction(work) {
  const session = await mongoose.startSession();
  let attempts = 0;
  try {
    return await session.withTransaction(
      async () => {
        check(
          ++attempts <= 4,
          "Concurrent update. Please retry.",
          409,
          "CONFLICT",
        );
        return work(session);
      },
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
        maxCommitTimeMS: 5000,
      },
    );
  } finally {
    await session.endSession();
  }
}
const uuid = (id) =>
  typeof id === "string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0);
function group(rows) {
  return Object.values(Object.groupBy(rows, (b) => b.bookingGroupId)).map(
    (slots) => ({
      bookingGroupId: slots[0].bookingGroupId,
      slots,
      total: sum(slots, "bookedPrice"),
      refunded: sum(slots, "refundAmount"),
    }),
  );
}
async function reserve(userId, body, weather) {
  const {
    requestId = randomUUID(),
    turfId,
    operatingDate,
    slotStarts,
    expectedTotalPaise,
    acknowledgedHighRisk,
  } = body;
  check(
    uuid(requestId) &&
      mongoose.isObjectIdOrHexString(turfId) &&
      typeof turfId === "string",
  );
  check(
    Array.isArray(slotStarts) &&
      slotStarts.length > 0 &&
      slotStarts.length < 24 &&
      slotStarts.every(
        (t) =>
          typeof t === "string" &&
          Number.isFinite(Date.parse(t)) &&
          new Date(t).toISOString() === t,
      ),
    "Select whole hours",
  );
  const starts = slotStarts.map(Date.parse);
  async function previous() {
    const rows = await Booking.find({ bookingGroupId: requestId })
      .sort("position")
      .lean();
    if (!rows.length) return;
    check(
      rows.length === starts.length &&
        rows.every(
          (r, i) =>
            r.userId.equals(userId) &&
            r.turfId.equals(turfId) &&
            r.operatingDate === operatingDate &&
            +r.startTime === starts[i],
        ),
      "Request reference already used",
      409,
      "ID_CONFLICT",
    );
    return group(rows)[0];
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    const prior = await previous();
    if (prior) return prior;
    const turf = await Turf.findOne({ _id: turfId, isActive: true });
    check(turf, "Turf unavailable", 404, "NOT_FOUND");
    const legal = grid(turf, operatingDate);
    check(
      starts[0] > Date.now() &&
        starts.every((t, i) => t === starts[0] + i * hour && legal.includes(t)),
      "Choose consecutive future hours on this schedule",
    );
    const forecast = await weather(turf, starts[0]);
    const rain = starts.map((t) => forecast.at(t));
    const total = turf.pricePerHour * starts.length;
    check(
      total === expectedTotalPaise &&
        (!rain.some((p) => p >= 60) || acknowledgedHighRisk === true),
      "Review the current price and rain risk before confirming.",
      409,
      "QUOTE_CHANGED",
      { total, rain },
    );
    const { name, address, latitude, longitude } = turf;
    try {
      const result = await transaction(async (session) => {
        // Editing and booking write the same revision. A stale read restarts the quote outside the transaction.
        const guard = await Turf.updateOne(
          { _id: turfId, revision: turf.revision, isActive: true },
          { $inc: { revision: 1 } },
          { session },
        );
        if (!guard.matchedCount) return null;
        grid(turf, operatingDate);
        check(starts[0] > Date.now(), "Slot started", 409, "SLOT_STARTED");
        const docs = await Booking.insertMany(
          starts.map((t, position) => ({
            bookingGroupId: requestId,
            position,
            userId,
            turfId,
            operatingDate,
            turfSnapshot: { name, address, latitude, longitude },
            startTime: new Date(t),
            endTime: new Date(t + hour),
            bookedPrice: turf.pricePerHour,
          })),
          { session, ordered: true },
        );
        return group(docs)[0];
      });
      if (result) return result;
    } catch (e) {
      if (e.code !== 11000) throw e;
      const saved = await previous();
      if (saved) return saved;
      check(
        false,
        "Another customer booked a selected hour. Choose again.",
        409,
        "SLOT_UNAVAILABLE",
      );
    }
  }
  check(false, "Availability changed. Try again.", 409, "CONFLICT");
}
async function own(req, session = null) {
  const bookingGroupId = req.params.groupId;
  check(uuid(bookingGroupId));
  const rows = await Booking.find({ bookingGroupId, userId: req.user.id })
    .sort("startTime")
    .session(session)
    .lean();
  check(rows.length, "Booking not found", 404, "NOT_FOUND");
  return rows;
}
function preview(rows, forecast, now) {
  const slots = rows.map(({ startTime, bookedPrice }) => {
    const rain =
      startTime - now < 24 * hour ? (forecast?.at(startTime) ?? null) : null;
    return {
      startTime,
      bookedPrice,
      rain,
      fetchedAt: rain == null ? null : forecast.fetchedAt,
      ...refund(now, startTime, bookedPrice, rain),
    };
  });
  return { slots, total: sum(slots, "amount") };
}
async function cancellation(req, weather, confirm) {
  const rows = await own(req);
  const first = rows[0];
  if (first.status === "cancelled") return group(rows)[0];
  const now = Date.now();
  check(
    first.startTime > now,
    "A slot has already started",
    409,
    "SLOT_STARTED",
  );
  const forecast =
    first.startTime - now < 24 * hour
      ? await weather(first.turfSnapshot, first.startTime)
      : null;
  if (!confirm) return preview(rows, forecast, Date.now());
  return transaction(async (session) => {
    const current = await own(req, session);
    if (current[0].status === "cancelled") return group(current)[0];
    const cancelledAt = new Date();
    const quote = preview(current, forecast, +cancelledAt);
    const { slots, total } = req.body;
    check(
      total === quote.total &&
        Array.isArray(slots) &&
        slots.length === quote.slots.length &&
        quote.slots.every(
          (s, i) =>
            slots[i]?.startTime === s.startTime.toISOString() &&
            slots[i].amount === s.amount &&
            slots[i].reason === s.reason,
        ),
      "Refund terms changed. Review again.",
      409,
      "REFUND_CHANGED",
      quote,
    );
    const result = await Booking.bulkWrite(
      current.map((b, i) => {
        const { amount, reason, rain, fetchedAt } = quote.slots[i];
        return {
          updateOne: {
            filter: { _id: b._id, userId: req.user.id, status: "confirmed" },
            update: {
              $set: {
                status: "cancelled",
                cancelledAt,
                refundAmount: amount,
                refundReason: reason,
                rainProbability: rain,
                forecastFetchedAt: fetchedAt,
              },
            },
          },
        };
      }),
      { session },
    );
    check(
      result.matchedCount === current.length,
      "Booking changed",
      409,
      "CONFLICT",
    );
    return group(await own(req, session))[0];
  });
}
export function routes(api, auth, owner, weather) {
  api.post("/bookings", auth, async (req, res) =>
    res.json(await reserve(req.user.id, req.body, weather)),
  );
  api.get("/bookings/my", auth, async (req, res) => {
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
  });
  api.get("/bookings/:groupId", auth, async (req, res) =>
    res.json(group(await own(req))[0]),
  );
  api.get("/bookings/:groupId/refund-preview", auth, async (req, res) =>
    res.json(await cancellation(req, weather, false)),
  );
  api.post("/bookings/:groupId/cancel", auth, async (req, res) =>
    res.json(await cancellation(req, weather, true)),
  );
  api.get(
    ["/owner/bookings", "/owner/stats"],
    auth,
    owner,
    async (req, res) => {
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
  );
}

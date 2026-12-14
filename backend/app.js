import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { User, Turf, Booking } from "./models.js";
import { check, field, listing, grid, hour } from "./rules.js";
import * as providers from "./providers.js";
import { routes, transaction } from "./bookings.js";

const profile = ({ _id, name, email, isOwner }) => ({
  _id,
  name,
  email,
  isOwner,
});
const limit = (max) =>
  rateLimit({
    windowMs: 60000,
    limit: max,
    message: {
      code: "RATE_LIMIT",
      message: "Too many requests. Retry in one minute.",
    },
  });
export function app({ geocode, weather } = providers) {
  const server = express(),
    api = express.Router();
  if (process.env.RENDER) server.set("trust proxy", 1);
  server.use(
    helmet(),
    cors({ origin: process.env.FRONTEND_ORIGIN }),
    express.json({ limit: "16kb" }),
  );
  server.use("/api", api);
  api.get("/health", (req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ ready });
  });
  api.use(limit(150), (req, res, next) => {
    req.body ??= {};
    next();
  });
  const loginLimit = limit(15);
  for (const mode of ["register", "login"]) {
    api.post("/auth/" + mode, loginLimit, async (req, res) => {
      const { password } = req.body,
        email = field(req.body.email, 254).toLowerCase();
      check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Enter a valid email");
      check(
        typeof password === "string" &&
          password.length >= 8 &&
          Buffer.byteLength(password) <= 72,
        "Use at least 8 characters and at most 72 bytes",
      );
      let user;
      if (mode === "register") {
        const name = field(req.body.name, 80);
        try {
          user = await User.create({
            name,
            email,
            passwordHash: await bcrypt.hash(password, 11),
          });
        } catch (e) {
          check(
            e.code !== 11000,
            "Email already registered",
            409,
            "EMAIL_TAKEN",
          );
          throw e;
        }
      } else {
        user = await User.findOne({ email }).select("+passwordHash");
        check(
          user && (await bcrypt.compare(password, user.passwordHash)),
          "Invalid email or password",
          401,
          "CREDENTIALS",
        );
      }
      res.json({
        user: profile(user),
        token: jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, {
          expiresIn: process.env.JWT_EXPIRES_IN || "1d",
        }),
      });
    });
  }
  async function auth(req, res, next) {
    let id;
    try {
      id = jwt.verify(
        req.get("Authorization")?.match(/^Bearer (.+)$/)?.[1],
        process.env.JWT_SECRET,
        { algorithms: ["HS256"] },
      ).sub;
    } catch {}
    req.user = id && (await User.findById(id));
    check(req.user, "Sign in again to continue", 401, "SESSION");
    next();
  }
  function owner(req, res, next) {
    check(req.user.isOwner, "Owner account required", 403, "FORBIDDEN");
    next();
  }
  api.get("/auth/me", auth, (req, res) => res.json(profile(req.user)));
  api.patch("/auth/become-owner", auth, async (req, res) => {
    req.user.isOwner = true;
    await req.user.save();
    res.json(profile(req.user));
  });
  api.param("id", (req, res, next, id) => {
    check(mongoose.isObjectIdOrHexString(id));
    next();
  });
  api.get("/turfs", async (req, res) => {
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
  });
  api.get("/owner/turfs", auth, owner, async (req, res) =>
    res.json(await Turf.find({ ownerId: req.user.id }).sort("-createdAt")),
  );
  api.post("/turfs", auth, owner, limit(5), async (req, res) => {
    const data = listing(req.body);
    res
      .status(201)
      .json(
        await Turf.create({
          ...data,
          ...(await geocode(data.address)),
          ownerId: req.user.id,
        }),
      );
  });
  async function getTurf(filter) {
    const t = await Turf.findOne(filter);
    check(t, "Turf unavailable", 404, "NOT_FOUND");
    return t;
  }
  api.get(
    "/turfs/:id",
    async (req, res, next) =>
      req.get("Authorization") ? auth(req, res, next) : next(),
    async (req, res) => {
      res.json(
        await getTurf({
          _id: req.params.id,
          $or: [{ isActive: true }, { ownerId: req.user?.id ?? null }],
        }),
      );
    },
  );
  api.patch(
    ["/turfs/:id", "/turfs/:id/status"],
    auth,
    owner,
    async (req, res) => {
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
  );
  api.get("/turfs/:id/slots", async (req, res) => {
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
  });
  routes(api, auth, owner, weather);
  server.use((req, res) =>
    res.status(404).json({ message: "Route not found", code: "NOT_FOUND" }),
  );
  server.use((e, req, res, next) => {
    if (e.status && /^[A-Z_]+$/.test(e.code || ""))
      return res
        .status(e.status)
        .json({ message: e.message, code: e.code, details: e.details });
    if (e.status === 400 || e.status === 413 || e.name === "ValidationError")
      return res
        .status(400)
        .json({ message: "Invalid request", code: "INVALID" });
    res
      .status(500)
      .json({ message: "Request failed. Please retry.", code: "SERVER" });
  });
  return server;
}


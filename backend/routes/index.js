import mongoose from "mongoose";
import { check } from "../services/rules.js";
import { auth, owner, limit } from "../middleware/access.js";
import { credentials, me, becomeOwner } from "../controllers/auth.js";
import { turfController } from "../controllers/turfs.js";
import { bookingController } from "../controllers/bookings.js";
export function registerRoutes(api, providers) {
  const turf = turfController(providers),
    booking = bookingController(providers.weather);
  const loginLimit = limit(15);
  api.post("/auth/register", loginLimit, credentials("register"));
  api.post("/auth/login", loginLimit, credentials("login"));
  api.get("/auth/me", auth, me);
  api.patch("/auth/become-owner", auth, becomeOwner);
  api.param("id", (req, res, next, id) => {
    check(mongoose.isObjectIdOrHexString(id));
    next();
  });
  api.get("/turfs", turf.list);
  api.get("/owner/turfs", auth, owner, turf.mine);
  api.post("/turfs", auth, owner, limit(5), turf.create);
  api.get(
    "/turfs/:id",
    async (req, res, next) =>
      req.get("Authorization") ? auth(req, res, next) : next(),
    turf.details,
  );
  api.patch(["/turfs/:id", "/turfs/:id/status"], auth, owner, turf.edit);
  api.get("/turfs/:id/slots", turf.slots);
  api.post("/bookings", auth, booking.create);
  api.get("/bookings/my", auth, booking.mine);
  api.get("/bookings/:groupId", auth, booking.details);
  api.get("/bookings/:groupId/refund-preview", auth, booking.preview);
  api.post("/bookings/:groupId/cancel", auth, booking.cancel);
  api.get(["/owner/bookings", "/owner/stats"], auth, owner, booking.report);
}

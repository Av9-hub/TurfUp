import { rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import { User } from "../models.js";
import { check } from "../services/rules.js";
export const limit = (max) =>
  rateLimit({
    windowMs: 60000,
    limit: max,
    message: {
      code: "RATE_LIMIT",
      message: "Too many requests. Retry in one minute.",
    },
  });
export async function auth(req, res, next) {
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
export function owner(req, res, next) {
  check(req.user.isOwner, "Owner account required", 403, "FORBIDDEN");
  next();
}

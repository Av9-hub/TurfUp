import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import { limit } from "./middleware/access.js";
import * as providers from "./services/providers.js";
import { registerRoutes } from "./routes/index.js";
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
  registerRoutes(api, { geocode, weather });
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

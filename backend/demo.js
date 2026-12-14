// Explicit local-only demo. No configured database is opened.
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { randomUUID } from "node:crypto";
import { connect } from "./models.js";
import { app } from "./app.js";
process.env.JWT_SECRET = randomUUID();
process.env.FRONTEND_ORIGIN = "http://localhost:5173";
process.env.GEOCODING_USER_AGENT =
  "TurfUpEvaluation/1.0 (https://github.com/Av9-hub/TurfUp)";
const db = await MongoMemoryReplSet.create({
  binary: { version: "7.0.24" },
  replSet: { count: 1 },
});
await connect(db.getUri());
app().listen(5000, "127.0.0.1", () => console.log("Temporary demo API ready"));

import "dotenv/config";
import { connect } from "./models.js";
import { app } from "./app.js";
if (
  !process.env.MONGODB_URI ||
  process.env.JWT_SECRET?.length < 32 ||
  !process.env.JWT_SECRET ||
  !process.env.FRONTEND_ORIGIN ||
  !process.env.GEOCODING_USER_AGENT
)
  throw Error("Check backend environment settings");
try {
  await connect(process.env.MONGODB_URI);
  app().listen(process.env.PORT || 5000, "0.0.0.0", () =>
    console.log("TurfUp ready"),
  );
} catch (error) {
  console.error(
    "Database startup error",
    error.name,
    error.code,
    error.reason?.type,
    error.cause?.code,
  );
  for (const server of error.reason?.servers?.values?.() ?? []) {
    console.error(
      "Replica connection",
      server.error?.name,
      server.error?.cause?.code,
    );
  }
  console.error(
    "Startup failed. Check MongoDB access, replica set and indexes.",
  );
  process.exit(1);
}

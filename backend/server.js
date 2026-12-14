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
} catch {
  console.error(
    "Startup failed. Check MongoDB access, replica set and indexes.",
  );
  process.exit(1);
}

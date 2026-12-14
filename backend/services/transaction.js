import mongoose from "mongoose";
import { check } from "./rules.js";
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

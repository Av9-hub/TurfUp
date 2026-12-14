import test from "node:test";
import assert from "node:assert/strict";
import { weather, geocode } from "./providers.js";
import { local, hour } from "./rules.js";

test("Timeout, malformed probabilities, cache, horizon and location isolation", async (t) => {
  const now = Date.now();
  const point = { latitude: 13, longitude: 77 };
  const mock = t.mock.method(globalThis, "fetch", async () => {
    throw Error("timeout");
  });
  assert.equal((await weather(point, now)).at(now), null);
  await assert.rejects(geocode("unavailable"), { status: 503 });
  mock.mock.mockImplementation(async () => ({
    ok: true,
    json: async () => ({
      utc_offset_seconds: 19800,
      hourly: {
        time: [0, 1, 2, 3].map((i) => local(now + i * hour)),
        precipitation_probability: [0, 60, 101, "50"],
      },
    }),
  }));
  const result = await weather(point, now);
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => result.at(now + i * hour)),
    [0, 60, null, null],
  );
  assert.equal(await weather(point, now), result);
  await weather({ ...point, latitude: 14 }, now);
  assert.equal((await weather(point, now + 30 * 24 * hour)).at(now), null);
  assert.equal(mock.mock.callCount(), 4);
});

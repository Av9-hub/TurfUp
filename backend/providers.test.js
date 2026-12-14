import test from "node:test";

test("Geoapify accepts venue coordinates and rejects city-only results", async (t) => {
  const previous = process.env.GEOAPIFY_KEY;
  process.env.GEOAPIFY_KEY = "test-only";
  t.after(() => {
    if (previous === undefined) delete process.env.GEOAPIFY_KEY;
    else process.env.GEOAPIFY_KEY = previous;
  });
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json({
      results: [
        {
          result_type: new URL(url).searchParams.get("text"),
          lat: 12.95,
          lon: 77.58,
        },
      ],
    }),
  );
  const venue = await import("./services/providers.js?venue");
  assert.deepEqual(await venue.geocode("amenity"), {
    latitude: 12.95,
    longitude: 77.58,
  });
  const city = await import("./services/providers.js?city");
  await assert.rejects(city.geocode("city"), { status: 400 });
});

test("WeatherAPI fallback uses exact UTC hours, preserves zero, and rejects invalid values", async (t) => {
  const previous = process.env.WEATHERAPI_KEY;
  process.env.WEATHERAPI_KEY = "test-only";
  t.after(() => {
    if (previous === undefined) delete process.env.WEATHERAPI_KEY;
    else process.env.WEATHERAPI_KEY = previous;
  });
  const { weather } = await import("./services/providers.js?rainBackup");
  const start = Date.parse("2026-12-13T18:30:00Z");
  const mock = t.mock.method(globalThis, "fetch", async (url) => {
    if (url.startsWith("https://api.open-meteo.com/"))
      return new Response(null, { status: 429 });
    assert.equal(new URL(url).hostname, "api.weatherapi.com");
    return Response.json({
      forecast: {
        forecastday: [
          {
            hour: [0, 60, 101, null].map((chance_of_rain, i) => ({
              time_epoch: start / 1000 + i * 3600,
              chance_of_rain,
            })),
          },
        ],
      },
    });
  });
  const point = { latitude: 13, longitude: 78 };
  const result = await weather(point, Date.now());
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => result.at(new Date(start + i * hour))),
    [0, 60, null, null, null],
  );
  assert.equal(await weather(point, Date.now()), result);
  assert.equal(mock.mock.callCount(), 2);
});
import assert from "node:assert/strict";
import { weather, geocode } from "./services/providers.js";
import { local, hour } from "./services/rules.js";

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
  assert.equal(mock.mock.callCount(), 5);
});
test("OSM geocoding uses a validated Photon point only when Nominatim is down", async (t) => {
  const provider = await import("./services/providers.js?fallback");
  const lookup = t.mock.method(globalThis, "fetch", async (url) => {
    if (url.startsWith("https://nominatim.")) return { ok: false, status: 503 };
    assert(url.startsWith("https://photon.komoot.io/"));
    return {
      ok: true,
      json: async () => ({
        features: [
          { geometry: { type: "Point", coordinates: [77.59, 12.95] } },
        ],
      }),
    };
  });
  const first = await provider.geocode("A public sports venue");
  assert.deepEqual(first, { latitude: 12.95, longitude: 77.59 });
  assert.deepEqual(await provider.geocode("A PUBLIC SPORTS VENUE"), first);
  assert.equal(lookup.mock.callCount(), 2);
});

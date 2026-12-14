import { check, local, hour } from "./rules.js";
const locations = new Map(),
  forecasts = new Map();
function put(cache, key, value) {
  if (cache.size >= 300) cache.delete(cache.keys().next().value);
  cache.set(key, value);
}
let next = 0,
  nominatimRetry = 0,
  weatherRetry = 0;
async function geoBackup(address) {
  try {
    const params = new URLSearchParams({
      apiKey: process.env.GEOAPIFY_KEY,
      text: address,
      format: "json",
      limit: 1,
    });
    const response = await fetch(
      "https://api.geoapify.com/v1/geocode/search?" + params,
      { signal: AbortSignal.timeout(4500), redirect: "error" },
    );
    if (!response.ok) return;
    const { results } = await response.json();
    if (!Array.isArray(results)) return;
    if (
      !results.length ||
      ["country", "state", "county", "city", "postcode"].includes(
        results[0].result_type,
      )
    )
      return [];
    const { lat, lon } = results[0];
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    return [{ lat: String(lat), lon: String(lon) }];
  } catch {
    return;
  }
}
export async function geocode(address) {
  const key = address.toLowerCase();
  if (locations.has(key)) return locations.get(key);
  check(
    Date.now() >= next,
    "Please retry the address in a moment",
    429,
    "RATE_LIMIT",
  );
  next = Date.now() + 1100;
  let rows = process.env.GEOAPIFY_KEY ? await geoBackup(address) : undefined;
  if (!Array.isArray(rows) && Date.now() >= nominatimRetry)
    try {
      const query = new URLSearchParams({
        q: address,
        format: "jsonv2",
        limit: "1",
      });
      const response = await fetch(
        "https://nominatim.openstreetmap.org/search?" + query,
        {
          headers: { "User-Agent": process.env.GEOCODING_USER_AGENT },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (response.ok) rows = await response.json();
      else {
        nominatimRetry = Date.now() + 30 * 60000;
        console.warn("Nominatim status", response.status);
      }
    } catch (e) {
      console.warn("Nominatim failed", e.name, e.cause?.code);
    }
  // Only fall back on service failure. Respect an explicit no-match result.
  if (!Array.isArray(rows)) {
    try {
      const params = new URLSearchParams({
        q: address,
        limit: "1",
        lang: "en",
      });
      const response = await fetch("https://photon.komoot.io/api/?" + params, {
        headers: { "User-Agent": process.env.GEOCODING_USER_AGENT },
        signal: AbortSignal.timeout(4000),
      });
      if (response.ok) {
        const { features } = await response.json();
        if (Array.isArray(features)) {
          rows = features.map((f) => {
            const [lon, lat] = f.geometry.coordinates;
            if (
              f.geometry.type !== "Point" ||
              !Number.isFinite(lat) ||
              !Number.isFinite(lon)
            )
              throw Error("Invalid point");
            return { lat: String(lat), lon: String(lon) };
          });
        }
      } else console.warn("Photon status", response.status);
    } catch (e) {
      console.warn("Photon failed", e.name, e.cause?.code, e.cause?.name);
    }
  }
  check(
    Array.isArray(rows),
    "Address service unavailable. Please retry.",
    503,
    "GEOCODER",
  );
  check(rows.length, "No match. Try a specific landmark, city and country.");
  const { lat, lon } = rows[0] ?? {};
  check(
    typeof lat === "string" &&
      lat.trim() &&
      typeof lon === "string" &&
      lon.trim() &&
      Math.abs(+lat) <= 90 &&
      Math.abs(+lon) <= 180,
    "Invalid location response. Please retry.",
    502,
    "GEOCODER",
  );
  const point = { latitude: +lat, longitude: +lon };
  put(locations, key, point);
  return point;
}
const empty = { at: () => null, fetchedAt: null };
let calls = [];
export async function weather({ latitude, longitude }, start) {
  if (start - Date.now() >= 16 * 24 * hour) return empty;
  const key = [latitude, longitude, local(Date.now()).slice(0, 10), 16].join(
    "/",
  );
  const cached = forecasts.get(key);
  if (cached?.until > Date.now()) return cached.result;
  // Budget conservatively for the longer 16-day request on the demo tier.
  const now = Date.now();
  calls = calls.filter((t) => now - t < 24 * hour);
  if (calls.length >= 2500 || calls.at(-60) > now - 60000) return empty;
  calls.push(Date.now());
  const result = load(latitude, longitude);
  put(forecasts, key, { until: Date.now() + 1800000, result });
  const data = await result;
  if (!data.fetchedAt) forecasts.delete(key);
  return data;
}
async function load(latitude, longitude) {
  const signal = AbortSignal.timeout(5000);
  const primary = await openMeteo(latitude, longitude);
  if (primary.fetchedAt || !process.env.WEATHERAPI_KEY) return primary;
  return rainBackup(latitude, longitude, signal);
}
async function rainBackup(latitude, longitude, signal) {
  try {
    const params = new URLSearchParams({
      key: process.env.WEATHERAPI_KEY,
      q: latitude + "," + longitude,
      days: 3,
      aqi: "no",
      alerts: "no",
    });
    const response = await fetch(
      "https://api.weatherapi.com/v1/forecast.json?" + params,
      { signal, redirect: "error" },
    );
    if (!response.ok) return empty;
    const data = await response.json();
    const values = new Map();
    for (const day of data.forecast.forecastday) {
      for (const row of day.hour) {
        const p = row.chance_of_rain;
        if (
          Number.isSafeInteger(row.time_epoch) &&
          Number.isFinite(p) &&
          p >= 0 &&
          p <= 100
        )
          values.set(row.time_epoch * 1000, p);
      }
    }
    if (!values.size) return empty;
    return { fetchedAt: new Date(), at: (t) => values.get(+t) ?? null };
  } catch {
    return empty;
  }
}
async function openMeteo(latitude, longitude) {
  if (Date.now() < weatherRetry) return empty;
  try {
    const params = new URLSearchParams({
      latitude,
      longitude,
      timezone: "Asia/Kolkata",
      hourly: "precipitation_probability",
      forecast_days: 16,
    });
    const response = await fetch(
      "https://api.open-meteo.com/v1/forecast?" + params,
      {
        signal: AbortSignal.timeout(process.env.WEATHERAPI_KEY ? 2800 : 4000),
        headers: {
          "User-Agent":
            process.env.GEOCODING_USER_AGENT || "TurfUpEvaluation/1.0",
        },
      },
    );
    if (!response.ok) {
      if (response.status === 429)
        weatherRetry =
          Date.now() +
          Math.max(60, Number(response.headers.get("retry-after")) || 0) * 1000;
      console.warn("Open-Meteo status", response.status);
      return empty;
    }
    const { hourly, utc_offset_seconds } = await response.json();
    const { time, precipitation_probability: p } = hourly;
    if (
      utc_offset_seconds !== 19800 ||
      !Array.isArray(time) ||
      !Array.isArray(p) ||
      p.length !== time.length ||
      !time.length
    )
      return empty;
    const values = new Map(
      time.map((s, i) => [
        s,
        Number.isFinite(p[i]) && p[i] >= 0 && p[i] <= 100 ? p[i] : null,
      ]),
    );
    if (!Array.from(values.values()).some(Number.isFinite)) return empty;
    return { fetchedAt: new Date(), at: (t) => values.get(local(t)) ?? null };
  } catch (e) {
    console.warn("Open-Meteo failed", e.name, e.cause?.code);
    return empty;
  }
}

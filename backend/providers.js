import { check, local, hour } from "./rules.js";
const locations = new Map(),
  forecasts = new Map();
function put(cache, key, value) {
  if (cache.size >= 300) cache.delete(cache.keys().next().value);
  cache.set(key, value);
}
let next = 0;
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
  let rows;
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
    else console.warn("Nominatim status", response.status);
  } catch (e) {
    console.warn("Nominatim failed", e.name, e.cause?.code);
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
      { signal: AbortSignal.timeout(4000) },
    );
    if (!response.ok) {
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
    return { fetchedAt: new Date(), at: (t) => values.get(local(t)) ?? null };
  } catch (e) {
    console.warn("Open-Meteo failed", e.name, e.cause?.code);
    return empty;
  }
}

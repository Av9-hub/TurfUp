export function check(
  ok,
  message = "Invalid input",
  status = 400,
  code = "INVALID",
  details,
) {
  if (!ok) throw Object.assign(new Error(message), { status, code, details });
}
export const hour = 3600000;
export const local = (t) =>
  new Date(+t + 5.5 * hour).toISOString().slice(0, 16);
export function grid(t, date, now = Date.now()) {
  check(
    typeof date === "string" && /^\d{4}-\d\d-\d\d$/.test(date),
    "Choose a date",
  );
  const first = Date.parse(date + "T" + t.openingTime + ":00+05:30");
  check(
    Number.isFinite(first) &&
      local(first).startsWith(date) &&
      date >= local(now).slice(0, 10) &&
      date <= local(now + 720 * hour).slice(0, 10),
    "Choose today through 30 days ahead (IST)",
  );
  return Array.from(
    { length: (parseInt(t.closingTime) - parseInt(t.openingTime) + 24) % 24 },
    (_, i) => first + i * hour,
  );
}
export function refund(now, start, price, rain) {
  const left = start - now;
  check(left > 0, "A slot has already started", 409, "SLOT_STARTED");
  const reason =
    left >= 24 * hour
      ? "ADVANCE_CANCELLATION"
      : rain >= 60
        ? "RAIN_CHECK"
        : rain == null
          ? "WEATHER_UNAVAILABLE"
          : "LATE_CANCELLATION";
  return {
    reason,
    amount: left >= 24 * hour || rain >= 60 ? price : Math.round(price / 2),
  };
}
export function field(s, max = 120, min = 1) {
  check(
    typeof s === "string" && s.trim().length >= min && s.trim().length <= max,
    "Check text fields and lengths",
  );
  return s.trim();
}
export const timePattern = /^(?:[01]\d|2[0-3]):00$/;
export function listing(b) {
  const { openingTime, closingTime, imageUrl = "", description = "" } = b;
  check(
    [openingTime, closingTime].every(
      (s) => typeof s === "string" && timePattern.test(s),
    ) && openingTime !== closingTime,
    "Use distinct whole hours",
  );
  const price = String(b.pricePerHour);
  check(
    ["string", "number"].includes(typeof b.pricePerHour) &&
      /^\d{1,9}(\.\d{1,2})?$/.test(price) &&
      +price > 0,
    "Enter a positive price with up to two decimals",
  );
  const url = field(imageUrl, 2048, 0);
  check(
    !url ||
      (URL.canParse(url) &&
        ["http:", "https:"].includes(new URL(url).protocol)),
    "Use an HTTP(S) image URL",
  );
  return {
    name: field(b.name),
    sport: field(b.sport, 60),
    address: field(b.address, 400, 4),
    description: field(description, 1200, 0),
    imageUrl: url,
    openingTime,
    closingTime,
    pricePerHour: Math.round(+price * 100),
  };
}

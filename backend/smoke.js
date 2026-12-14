// Run only against a dedicated evaluation deployment. Uses real APIs and retains demo history.
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import { local, hour } from "./services/rules.js";
const origin = process.argv[2];
if (!origin || !/^https:\/\/[\w.-]+$|^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
  throw Error("Supply the dedicated demo API origin");
async function call(path, token, body, method = body ? "POST" : "GET") {
  const r = await fetch(origin + "/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(path + " " + r.status + " " + (await r.json()).message);
  return r.json();
}
assert.equal((await call("health")).ready, true);
const file = ".env.smoke";
const accounts = existsSync(file)
  ? JSON.parse(readFileSync(file, "utf8"))
  : ["Demo Owner", "Demo Player"].map((name) => ({
      name,
      email: randomUUID() + "@example.org",
      password: randomUUID(),
    }));
if (!existsSync(file))
  writeFileSync(file, JSON.stringify(accounts), { flag: "wx" });
async function signIn(account) {
  try {
    await call("auth/register", null, account);
  } catch (e) {
    if (!e.message.includes("409")) throw e;
  }
  return (await call("auth/login", null, account)).token;
}
const owner = await signIn(accounts[0]),
  player = await signIn(accounts[1]);
await call("auth/become-owner", owner, {}, "PATCH");
const venues = [
  ["Parkside Arena", "Football", "Cubbon Park, Bengaluru, India", 1000],
  ["Lakeside Nets", "Cricket", "Lumbini Park, Hyderabad, India", 850],
  ["Marina Five", "Futsal", "Marina Beach, Chennai, India", 1200],
];
const existing = await call("owner/turfs", owner);
for (const [title, sport, address, pricePerHour] of venues) {
  const name = title + " · Demo";
  if (existing.some((t) => t.name === name)) continue;
  await wait(1300);
  await call("turfs", owner, {
    name,
    address,
    sport,
    pricePerHour,
    description:
      "Fictional evaluation listing at a public landmark. No physical reservation.",
    openingTime: "06:00",
    closingTime: "01:00",
  });
  console.log("Published", name);
}
const turf = (await call("turfs?search=Parkside")).find(
  (t) => t.name === "Parkside Arena · Demo",
);
const own = (await call("owner/turfs", owner)).find((t) => t._id === turf?._id);
assert(own);
const operatingDate = local(Date.now() + 24 * hour).slice(0, 10);
const path = "turfs/" + own._id + "/slots?date=" + operatingDate;
const { slots } = await call(path);
const start = slots.findIndex(
  (s, i) => s.status === "free" && slots[i + 1]?.status === "free",
);
assert(start >= 0);
const chosen = slots.slice(start, start + 2);
console.log(
  "Rain probabilities",
  chosen.map((s) => s.rain),
);
const result = await call("bookings", player, {
  turfId: own._id,
  operatingDate,
  slotStarts: chosen.map((s) => s.startTime),
  requestId: randomUUID(),
  expectedTotalPaise: own.pricePerHour * 2,
  acknowledgedHighRisk: true,
});
assert.equal((await call(path)).slots[start].status, "booked");
const base = "bookings/" + result.bookingGroupId;
const preview = await call(base + "/refund-preview", player);
const cancelled = await call(base + "/cancel", player, preview);
assert.equal(cancelled.refunded, preview.total);
assert(
  (await call(path)).slots
    .slice(start, start + 2)
    .every((s) => s.status === "free"),
);
console.log(
  "Confirmed, refunded",
  cancelled.refunded,
  "paise and released both hours",
);

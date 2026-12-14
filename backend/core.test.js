import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { app } from "./app.js";
import { Booking, connect } from "./models.js";
import { refund, hour, grid, local, check } from "./services/rules.js";

for (const [left, rain, amount] of [
  [25 * hour, null, 101],
  [24 * hour, 0, 101],
  [24 * hour - 60000, 59, 51],
  [24 * hour - 1, null, 51],
  [1, 60, 101],
  [hour, 90, 101],
  [1, 0, 51],
]) {
  test("Refund at " + left + "ms, rain " + rain, () =>
    assert.equal(refund(0, left, 101, rain).amount, amount),
  );
}
test("Started hours rejected", () => {
  for (const t of [0, -1])
    assert.throws(() => refund(0, t, 100, 90), /started/);
});
test("Overnight IST grid and date boundaries", () => {
  const t = { openingTime: "22:00", closingTime: "02:00" };
  const now = Date.parse("2026-10-01T00:00:00Z");
  assert.deepEqual(grid(t, "2026-10-01", now).map(local), [
    "2026-10-01T22:00",
    "2026-10-01T23:00",
    "2026-10-02T00:00",
    "2026-10-02T01:00",
  ]);
  assert.equal(grid(t, "2026-10-31", now).length, 4);
  for (const d of ["2026-11-01", "2026-09-30", "2026-10-32"])
    assert.throws(() => grid(t, d, now));
});
test("Replica set API", async (t) => {
  process.env.JWT_SECRET = randomUUID();
  const db = await MongoMemoryReplSet.create({
    binary: { version: "7.0.24" },
    replSet: { count: 1 },
  });
  t.after(async () => {
    await mongoose.disconnect();
    await db.stop();
  });
  await connect(db.getUri());
  const now = Date.now(),
    first =
      Math.floor((now + 5.5 * hour) / hour) * hour - 5.5 * hour + 2 * hour;
  const iso = (i) => new Date(first + i * hour).toISOString();
  let rains = [];
  const http = request(
    app({
      geocode: async (a) => {
        check(a !== "unknown", "No match");
        return { latitude: 12, longitude: 77 };
      },
      weather: async () => ({
        fetchedAt: new Date(),
        at: (t) => rains[(t - first) / hour] ?? null,
      }),
    }),
  );
  const call = (token, path, body, method = body ? "post" : "get") =>
    http[method]("/api/" + path)
      .set("Authorization", "Bearer " + token)
      .send(body);
  const password = randomUUID();
  async function signup(name) {
    const r = await http
      .post("/api/auth/register")
      .send({ name, email: name + "@example.org", password })
      .expect(200);
    assert(!r.body.user.passwordHash);
    return r.body.token;
  }
  const owner = await signup("owner"),
    a = await signup("alice"),
    b = await signup("bob");
  await t.test(
    "Signup rejects digits in names and accepts multilingual names",
    async () => {
      for (const name of ["123", "Alex2", "अजय३", "---"]) {
        await http
          .post("/api/auth/register")
          .send({ name, email: "check@example.org", password })
          .expect(400);
      }
      await http
        .post("/api/auth/register")
        .send({ name: "अजय D’Souza", email: "check@example.org", password })
        .expect(200);
    },
  );
  const hh = (i) => local(first + i * hour).slice(11);
  const data = {
    name: "Arena",
    sport: "Football",
    address: "Bengaluru, India",
    openingTime: hh(-2),
    closingTime: hh(16),
    pricePerHour: "1000",
  };
  const operatingDate = local(first - 2 * hour).slice(0, 10);
  await call(owner, "auth/become-owner", {}, "patch").expect(200);
  await call(a, "turfs", data).expect(403);
  await call(owner, "turfs", { ...data, address: "unknown" }).expect(400);
  const create = async () =>
    (await call(owner, "turfs", data).expect(201)).body._id;
  const turfId = await create(),
    other = await create(),
    path = "turfs/" + turfId;
  const payload = (slots, extra = {}) => ({
    requestId: randomUUID(),
    turfId,
    operatingDate,
    slotStarts: slots.map(iso),
    expectedTotalPaise: slots.length * 100000,
    ...extra,
  });
  const book = (token, body) => call(token, "bookings", body);
  const patch = (body, user = owner) => call(user, path, body, "patch");
  await t.test(
    "Authorization, availability and invalid selections",
    async () => {
      await http.post("/api/bookings").send({}).expect(401);
      await call(b, "auth/become-owner", {}, "patch").expect(200);
      await patch({ name: "Other" }, b).expect(404);
      const res = await http
        .get("/api/" + path + "/slots?date=" + operatingDate)
        .expect(200);
      assert.equal(res.body.slots[2].rain, null);
      for (const slots of [[0, 2], [0.5], [-2], [17], []])
        await book(a, payload(slots)).expect(400);
      await book(a, payload([0], { expectedTotalPaise: 1 })).expect(409);
    },
  );
  await t.test(
    "Single winner, separate turf and idempotent retry",
    async () => {
      const p = payload([4]),
        q = payload([4]);
      const results = await Promise.all([book(a, p), book(b, q)]);
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      assert.equal(await Booking.countDocuments({ turfId }), 1);
      await book(
        results[0].status === 200 ? a : b,
        results[0].status === 200 ? p : q,
      ).expect(200);
      await book(a, payload([4], { turfId: other })).expect(200);
    },
  );
  await t.test(
    "Overlapping group rollback including non-conflicting first hour",
    async () => {
      const r = await Promise.all([
        book(a, payload([6, 7])),
        book(b, payload([7, 8])),
      ]);
      assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]);
      assert.equal(await Booking.countDocuments({ turfId }), 3);
      const p = payload([3, 4]);
      await book(a, p).expect(409);
      assert.equal(
        await Booking.countDocuments({ bookingGroupId: p.requestId }),
        0,
      );
    },
  );
  await t.test(
    "Rain warning, locked address, price snapshot, changed and concurrent refunds",
    async () => {
      rains = [70, 65, 20];
      const p = payload([0, 1, 2]);
      await book(a, p).expect(409);
      p.acknowledgedHighRisk = true;
      await book(a, p).expect(200);
      await patch({ address: "Another city" }).expect(409);
      await patch({ pricePerHour: "1200" }).expect(200);
      const base = "bookings/" + p.requestId,
        preview = base + "/refund-preview",
        cancel = base + "/cancel";
      await call(b, base).expect(404);
      await call(b, cancel, {}).expect(404);
      const quote = (await call(a, preview).expect(200)).body;
      assert.equal(quote.total, 250000);
      rains = [];
      const changed = await call(a, cancel, quote).expect(409);
      assert.equal(changed.body.details.slots[0].reason, "WEATHER_UNAVAILABLE");
      assert.equal(await Booking.countDocuments({ status: "cancelled" }), 0);
      rains = [70, 65, 20];
      const results = await Promise.all([
        call(a, cancel, quote),
        call(a, cancel, quote),
      ]);
      for (const r of results) assert.equal(r.body.refunded, 250000);
      assert.equal(await Booking.countDocuments({ status: "cancelled" }), 3);
      rains = [];
      await book(b, payload([0], { expectedTotalPaise: 120000 })).expect(200);
      const stats = (await call(owner, "owner/stats").expect(200)).body;
      assert.deepEqual(stats, { gross: 820000, refunds: 250000, net: 570000 });
      await call(owner, path + "/status", { isActive: false }, "patch").expect(
        200,
      );
      await book(a, payload([1])).expect(404);
      await call(a, base).expect(200);
      await call(a, "bookings/my").expect(200);
      await call(owner, path + "/status", { isActive: true }, "patch").expect(
        200,
      );
      await book(a, payload([1]))
        .expect(409)
        .expect((r) => assert.equal(r.body.details.total, 120000));
      const filtered = await call(b, "owner/stats?turfId=" + turfId).expect(
        200,
      );
      assert.equal(filtered.body.gross, 0);
    },
  );
  await t.test("Entire group rejected once one slot starts", async () => {
    const p = payload([10, 11], { turfId: other });
    await book(b, p).expect(200);
    const route = "bookings/" + p.requestId;
    const quote = await call(b, route + "/refund-preview").expect(200);
    // Only the disposable test replica is changed here.
    await Booking.updateOne(
      { bookingGroupId: p.requestId, position: 0 },
      {
        $set: {
          startTime: new Date(first - 2 * hour),
          endTime: new Date(first - hour),
        },
      },
    );
    await call(b, route + "/cancel", quote.body)
      .expect(409)
      .expect((r) => assert.equal(r.body.code, "SLOT_STARTED"));
    assert.equal(
      await Booking.countDocuments({
        bookingGroupId: p.requestId,
        status: "confirmed",
      }),
      2,
    );
  });
  await t.test(
    "Advance cancellation ignores weather, reconfirms changed terms and persists once",
    async () => {
      const p = payload([2, 3], {
        turfId: other,
        operatingDate: local(first - 2 * hour + 24 * hour).slice(0, 10),
        slotStarts: [iso(26), iso(27)],
      });
      await book(a, p).expect(200);
      const route = "bookings/" + p.requestId;
      const { body: q } = await call(a, route + "/refund-preview").expect(200);
      assert.equal(q.total, 200000);
      assert(
        q.slots.every(
          (s) => s.reason === "ADVANCE_CANCELLATION" && s.rain === null,
        ),
      );
      const cancel = (body) => call(a, route + "/cancel", body);
      await cancel({ ...q, total: 1 }).expect(409);
      const saved = await cancel(q).expect(200);
      const replay = await cancel(q).expect(200);
      assert.deepEqual(saved.body, replay.body);
    },
  );
  await t.test(
    "An edit during forecast fetch invalidates the booking quote",
    async () => {
      let edited = false;
      const racing = request(
        app({
          weather: async () => {
            if (!edited) {
              edited = true;
              await patch({ pricePerHour: "1300" }).expect(200);
            }
            return { at: () => 0, fetchedAt: new Date() };
          },
        }),
      );
      const p = payload([13], { expectedTotalPaise: 120000 });
      const response = await racing
        .post("/api/bookings")
        .set("Authorization", "Bearer " + a)
        .send(p)
        .expect(409);
      assert.equal(response.body.code, "QUOTE_CHANGED");
      assert.equal(response.body.details.total, 130000);
      assert.equal(
        await Booking.countDocuments({ bookingGroupId: p.requestId }),
        0,
      );
      await book(a, { ...p, expectedTotalPaise: 130000 }).expect(200);
    },
  );
  await t.test(
    "Overlapping idempotent retries have one stored group and cannot be reused by a different user",
    async () => {
      const p = payload([12, 13], { turfId: other });
      const [x, y] = await Promise.all([book(a, p), book(a, p)]);
      assert.equal(x.status, 200);
      assert.equal(y.status, 200);
      assert.equal(x.body.slots[0]._id, y.body.slots[0]._id);
      assert.equal(
        await Booking.countDocuments({ bookingGroupId: p.requestId }),
        2,
      );
      await book(b, p).expect(409);
      await book(a, { ...p, slotStarts: [iso(14)] }).expect(409);
    },
  );
  await t.test(
    "Signup normalization, failed login and session privacy",
    async () => {
      await http
        .post("/api/auth/register")
        .send({ name: "duplicate", email: " ALICE@EXAMPLE.ORG ", password })
        .expect(409);
      await http
        .post("/api/auth/login")
        .send({ email: "alice@example.org", password: randomUUID() })
        .expect(401);
      const login = await http
        .post("/api/auth/login")
        .send({ email: " Alice@example.org ", password })
        .expect(200);
      const me = await call(login.body.token, "auth/me").expect(200);
      assert.equal(me.body.email, "alice@example.org");
      assert.equal(me.body.isOwner, false);
      assert(!("passwordHash" in me.body));
      await call("invalid", "auth/me").expect(401);
    },
  );
});

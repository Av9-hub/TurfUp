import React from "react";
import { money, interval } from "../utils/format";
import { Rain } from "../components/Rain";
export const reasons = {
  ADVANCE_CANCELLATION: "24+ hours ahead · 100%",
  RAIN_CHECK: "Rain check · 100%",
  WEATHER_UNAVAILABLE: "Forecast unavailable · 50%",
  LATE_CANCELLATION: "Late cancellation · 50%",
};
export function Summary({ group: g, owner = false, children }) {
  const first = g.slots[0],
    cancelled = first.status === "cancelled";
  const status = cancelled
    ? "Cancelled"
    : Date.parse(g.slots.at(-1).endTime) <= Date.now()
      ? "Completed"
      : Date.parse(first.startTime) <= Date.now()
        ? "In progress"
        : "Upcoming";
  return (
    <section className="card p-5">
      <small>
        {status} {owner && " · " + first.userId?.name}
      </small>
      <h3>{first.turfSnapshot.name}</h3>
      <p>{first.turfSnapshot.address}</p>
      <p className="text-xs">Ref {g.bookingGroupId}</p>
      {g.slots.map((s) => (
        <div key={s.startTime} className="line">
          <div className="row">
            {interval(s)} <b>{money(s.bookedPrice)}</b>
          </div>
          {"rain" in s && <Rain p={s.rain} />}
          {cancelled && (
            <p>
              {reasons[s.refundReason]} · {money(s.refundAmount)}
            </p>
          )}
        </div>
      ))}
      <b>
        Simulated total {money(g.total)}{" "}
        {cancelled && " · Refunded " + money(g.refunded)}
      </b>
      {children}
    </section>
  );
}

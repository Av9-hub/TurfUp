import { pages, endpoints } from "../config/urls";
import React from "react";
import { useState, useContext } from "react";
import { Link, useParams } from "react-router-dom";
import { Session } from "../context/Session";
import { api } from "../services/api";
import { useAction, useLoad } from "../hooks/requests";
import { money, day, interval } from "../utils/format";
import { Rain } from "../components/Rain";
import { Summary } from "../components/Summary";
export function Details() {
  const { id } = useParams();
  const [date, setDate] = useState(day());
  const [notice, setNotice] = useState("");
  const [data, reload, pending] = useLoad(endpoints.slots(id, date));
  return (
    <>
      <Link className="link" to={pages.home}>
        ← Explore
      </Link>
      <div className="row my-5">
        <h1>{data?.turf.name || "Availability"}</h1>
        <label>
          Opening date · IST
          <input
            type="date"
            value={date}
            min={day()}
            max={day(30)}
            onChange={(e) => {
              setNotice("");
              setDate(e.target.value || day());
            }}
          />
        </label>
      </div>
      {notice && (
        <p className="notice" role="alert">
          {notice}
        </p>
      )}
      {data ? (
        <Schedule {...data} date={date} reload={reload} setNotice={setNotice} />
      ) : (
        pending
      )}
    </>
  );
}
function Schedule({ turf: t, slots, date, reload, setNotice }) {
  const { user } = useContext(Session);
  const [selected, set] = useState([]),
    [ack, agree] = useState(false),
    [result, done] = useState(null);
  const [run, busy, error, show] = useAction();
  const [requestId, identify] = useState(() => crypto.randomUUID());
  const [changed, update] = useState(null);
  const chosen = selected.map((i, j) =>
    changed ? { ...slots[i], rain: changed.rain[j] } : slots[i],
  );
  const high = chosen.some((s) => s.rain >= 60);
  const total = changed?.total ?? chosen.length * t.pricePerHour;
  function toggle(i) {
    setNotice("");
    const next = selected.includes(i)
      ? selected.filter((j) => j !== i)
      : [...selected, i].sort((a, b) => a - b);
    if (next.length && next.at(-1) - next[0] !== next.length - 1)
      return show("Select adjacent hours. Remove hours from either end.");
    set(next);
    agree(false);
    show("");
    identify(crypto.randomUUID());
    update(null);
  }
  function book() {
    run(async () => {
      try {
        done(
          await api(endpoints.bookings, {
            requestId,
            turfId: t._id,
            operatingDate: date,
            slotStarts: chosen.map((s) => s.startTime),
            expectedTotalPaise: total,
            acknowledgedHighRisk: ack,
          }),
        );
      } catch (e) {
        if (e.code === "QUOTE_CHANGED") {
          update(e.details);
          agree(false);
        } else if (
          [409, 400, 404].includes(e.status) ||
          [
            "SLOT_UNAVAILABLE",
            "STALE",
            "SLOT_STARTED",
            "CONFLICT",
            "INVALID",
            "NOT_FOUND",
          ].includes(e.code)
        ) {
          setNotice(e.message);
          reload();
          window.scrollTo(0, 0);
          return;
        }
        throw e;
      }
    });
  }
  if (result)
    return (
      <div className="compact card">
        <h2>Booking confirmed</h2>
        <Summary group={result} />
        <Link className="btn" to={pages.bookings}>
          My Bookings
        </Link>
      </div>
    );
  return (
    <>
      <p>
        {t.sport} · {t.address}
      </p>
      <p>{t.description}</p>
      <p>
        {t.openingTime} – {t.closingTime} IST{" "}
        {t.closingTime < t.openingTime && "(next day)"} ·{" "}
        {money(
          changed && chosen.length ? total / chosen.length : t.pricePerHour,
        )}{" "}
        / hour
      </p>
      <div className="layout mt-7">
        <section>
          <h2>Choose consecutive hours</h2>
          <p>
            Each slot lasts 60 minutes. Overnight slots follow the opening date.
          </p>
          {slots.some((s) => s.rain == null) && (
            <p>Forecast unavailable for some hours — you can still book.</p>
          )}
          <div className="grid sm:grid-cols-2 gap-3 mt-5">
            {slots.map((s, i) => (
              <button
                className="slot card"
                key={s.startTime}
                disabled={busy || s.status !== "free"}
                aria-pressed={selected.includes(i)}
                onClick={() => toggle(i)}
              >
                {interval(s)}
                <small>
                  {s.status === "free"
                    ? selected.includes(i)
                      ? "Selected"
                      : "Available"
                    : s.status}
                </small>
                <Rain p={s.rain} />
              </button>
            ))}
          </div>
          {chosen.length > 0 && (
            <div className="jump">
              <a href="#review" className="btn w-full">
                Review {chosen.length} {chosen.length === 1 ? "hour" : "hours"}{" "}
                · {money(total)} ↓
              </a>
            </div>
          )}
        </section>
        <aside id="review" className="card p-6">
          <h2>Review booking</h2>
          {!chosen.length && <p>Select an available hour to begin.</p>}
          {chosen.map((s) => (
            <div className="line" key={s.startTime}>
              {interval(s)}
              <Rain p={s.rain} />
              {money(total / chosen.length)}
            </div>
          ))}
          <h3 className="row my-4">
            Total <span>{money(total)}</span>
          </h3>
          <p>Simulated payment only. Slots are open until confirmed.</p>
          {high && (
            <label className="notice">
              <input
                type="checkbox"
                checked={ack}
                onChange={(e) => agree(e.target.checked)}
              />{" "}
              I understand the rain risk is at least 60% for one or more hours.
            </label>
          )}
          {error}
          {user ? (
            <button
              className="btn w-full mt-4"
              disabled={busy || !chosen.length || (high && !ack)}
              onClick={book}
            >
              {busy ? "Booking…" : "Confirm booking"}
            </button>
          ) : (
            <Link
              className="btn mt-4"
              state={{ from: pages.turf(t._id) }}
              to={pages.login}
            >
              Sign in to book
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}

import React, { useState, useContext, useRef, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import {
  api,
  Session,
  money,
  dateTime,
  day,
  interval,
  Rain,
  useLoad,
  useAction,
} from "./shared";

export function Details() {
  const { id } = useParams();
  const [date, setDate] = useState(day());
  const [notice, setNotice] = useState("");
  const [data, reload, pending] = useLoad(
    "/turfs/" + id + "/slots?date=" + date,
  );
  return (
    <>
      <Link className="link" to="/">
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
          await api("/bookings", {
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
        <Link className="btn" to="/bookings">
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
              state={{ from: "/turf/" + t._id }}
              to="/login"
            >
              Sign in to book
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}
const reasons = {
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
export function History() {
  const [groups, reload, pending] = useLoad("/bookings/my");
  const [id, set] = useState(null);
  return (
    <>
      <h1>My Bookings</h1>
      <p className="mb-6">Times in IST · All amounts are simulated.</p>
      {!groups ? (
        pending
      ) : !groups.length ? (
        <Link to="/" className="link">
          Find your first turf →
        </Link>
      ) : (
        <div className="cards">
          {groups.map((g) => (
            <Summary group={g} key={g.bookingGroupId}>
              {g.slots[0].status === "confirmed" &&
                Date.parse(g.slots[0].startTime) > Date.now() && (
                  <button
                    className="outline mt-4 block"
                    onClick={() => set(g.bookingGroupId)}
                  >
                    Preview refund & cancel
                  </button>
                )}
            </Summary>
          ))}
        </div>
      )}
      {id && <Refund id={id} close={() => set(null)} reload={reload} />}
    </>
  );
}
function Refund({ id, close, reload }) {
  const ref = useRef();
  const [quote, set] = useState();
  const [run, busy, error] = useAction();
  const base = "/bookings/" + id;
  const finish = () => {
    close();
    reload();
  };
  function retry() {
    run(async () => {
      const q = await api(base + "/refund-preview");
      if (q.bookingGroupId) return finish();
      set(q);
    });
  }
  useEffect(() => {
    ref.current.showModal();
    retry();
  }, []);
  function confirm() {
    run(async () => {
      try {
        await api(base + "/cancel", quote);
        finish();
      } catch (e) {
        if (e.code === "REFUND_CHANGED") set(e.details);
        throw e;
      }
    });
  }
  return (
    <dialog ref={ref} onCancel={close} className="card p-6">
      <h2>Cancel entire booking?</h2>
      <p>Simulated refund · All selected hours will be released.</p>
      {quote?.slots.map((s) => (
        <div className="line" key={s.startTime}>
          <div className="row">
            {dateTime(s.startTime)} <b>{money(s.amount)}</b>
          </div>
          <p>{reasons[s.reason]}</p>
          {s.fetchedAt && (
            <p>
              {s.rain}% rain · Checked {dateTime(s.fetchedAt)}
            </p>
          )}
        </div>
      ))}
      {quote && <h3>Total refund {money(quote.total)}</h3>}
      {error}
      <div className="row mt-5">
        <button disabled={busy} onClick={close}>
          Keep booking
        </button>
        <button className="outline" disabled={busy} onClick={retry}>
          Retry preview
        </button>
        <button className="btn" onClick={confirm} disabled={!quote || busy}>
          {busy ? "Checking…" : "Confirm cancellation"}
        </button>
      </div>
    </dialog>
  );
}

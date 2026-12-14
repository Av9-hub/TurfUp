import { pages, endpoints } from "../config/urls";
import React from "react";
import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import { useAction, useLoad } from "../hooks/requests";
import { money, dateTime } from "../utils/format";
import { Summary, reasons } from "../components/Summary";
export function History() {
  const [groups, reload, pending] = useLoad(endpoints.myBookings);
  const [id, set] = useState(null);
  return (
    <>
      <h1>My Bookings</h1>
      <p className="mb-6">Times in IST · All amounts are simulated.</p>
      {!groups ? (
        pending
      ) : !groups.length ? (
        <Link to={pages.home} className="link">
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

  const finish = () => {
    close();
    reload();
  };
  function retry() {
    run(async () => {
      const q = await api(endpoints.preview(id));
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
        await api(endpoints.cancel(id), quote);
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

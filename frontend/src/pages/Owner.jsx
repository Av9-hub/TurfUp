import React from "react";
import { useState, useContext } from "react";
import { Session } from "../context/Session";
import { api } from "../services/api";
import { useAction, useLoad } from "../hooks/requests";
import { money } from "../utils/format";
import { Card } from "../components/Card";
import { Summary } from "../components/Summary";
export default function Owner() {
  const { user, setUser } = useContext(Session);
  const [run, busy, error] = useAction();
  if (!user.isOwner)
    return (
      <section className="compact card">
        <h2>List your ground</h2>
        <p>
          Set your hourly price, publish your schedule and track bookings. You
          can still book as a customer.
        </p>
        {error}
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            run(async () =>
              setUser(await api("/auth/become-owner", {}, "PATCH")),
            )
          }
        >
          Become a Turf Owner
        </button>
      </section>
    );
  return <Dashboard />;
}
function Dashboard() {
  const [turfs, reload, pending] = useLoad("/owner/turfs");
  const [edit, set] = useState(null);
  const [run, busy, error] = useAction();
  if (edit)
    return (
      <Editor
        t={edit}
        close={() => set(null)}
        saved={() => {
          set(null);
          reload();
        }}
      />
    );
  if (!turfs) return pending;
  return (
    <>
      <div className="row mb-6">
        <h1>My turfs</h1>
        <button className="btn" onClick={() => set({})}>
          + Add turf
        </button>
      </div>
      {error}
      {!turfs.length ? (
        <p>Add your first turf to start taking bookings.</p>
      ) : (
        <>
          <div className="cards">
            {turfs.map((t) => (
              <Card t={t} key={t._id}>
                <button className="link" onClick={() => set(t)}>
                  Edit
                </button>
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api(
                        "/turfs/" + t._id + "/status",
                        { isActive: !t.isActive },
                        "PATCH",
                      );
                      reload();
                    })
                  }
                >
                  {t.isActive ? "Deactivate" : "Activate"}
                </button>
              </Card>
            ))}
          </div>
          <Report turfs={turfs} />
        </>
      )}
    </>
  );
}
function Report({ turfs }) {
  const [filter, set] = useState("");
  const [stats, , loading] = useLoad("/owner/stats" + filter);
  const [groups, , pending] = useLoad("/owner/bookings" + filter);
  return (
    <section className="mt-12">
      <div className="row">
        <h2>Customer bookings</h2>
        <select
          aria-label="Filter by turf"
          onChange={(e) => set(e.target.value)}
        >
          <option value="">All turfs</option>
          {turfs.map((t) => (
            <option key={t._id} value={"?turfId=" + t._id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      {stats ? (
        <p className="my-5">
          Simulated gross {money(stats.gross)} · Refunds {money(stats.refunds)}{" "}
          · Net {money(stats.net)}
        </p>
      ) : (
        loading
      )}
      {!groups ? (
        pending
      ) : groups.length ? (
        <div className="cards">
          {groups.map((g) => (
            <Summary owner group={g} key={g.bookingGroupId} />
          ))}
        </div>
      ) : (
        <p>No bookings yet.</p>
      )}
    </section>
  );
}
function Editor({ t, close, saved }) {
  const [run, busy, error] = useAction();
  return (
    <form
      className="compact card"
      onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target));
        run(async () => {
          await api(
            "/turfs" + (t._id ? "/" + t._id : ""),
            body,
            t._id ? "PATCH" : "POST",
          );
          saved();
        });
      }}
    >
      <h2>{t._id ? "Edit" : "Add"} turf</h2>
      <label>
        Turf name
        <input required name="name" maxLength="120" defaultValue={t.name} />
      </label>
      <label>
        Sport
        <input required name="sport" maxLength="60" defaultValue={t.sport} />
      </label>
      <label>
        Public address
        <input
          required
          name="address"
          maxLength="400"
          placeholder="Landmark, city, state, country"
          defaultValue={t.address}
        />
      </label>
      <p>
        Public venue addresses are sent to Geoapify, OpenStreetMap Nominatim or
        Photon. Leave out personal information.
      </p>
      <label>
        Hourly price (₹)
        <input
          required
          type="number"
          min="0.01"
          max="999999999.99"
          step="0.01"
          name="pricePerHour"
          defaultValue={t._id ? t.pricePerHour / 100 : ""}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        {["openingTime", "closingTime"].map((key, i) => (
          <label key={key}>
            {i ? "Closes" : "Opens"} (IST)
            <select name={key} defaultValue={t[key] || (i ? "22:00" : "06:00")}>
              {Array.from({ length: 24 }, (_, n) => (
                <option key={n}>{String(n).padStart(2, "0") + ":00"}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <label>
        Description (optional)
        <textarea
          name="description"
          maxLength="1200"
          defaultValue={t.description}
        />
      </label>
      <label>
        Image URL (optional)
        <input
          name="imageUrl"
          type="url"
          defaultValue={t.imageUrl}
          placeholder="https://…"
        />
      </label>
      {error}
      <div className="row">
        <button type="button" disabled={busy} onClick={close}>
          Back
        </button>
        <button className="btn" disabled={busy}>
          {busy ? "Saving…" : t._id ? "Save changes" : "Publish turf"}
        </button>
      </div>
    </form>
  );
}

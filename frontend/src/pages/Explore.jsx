import { pages, endpoints } from "../config/urls";
import React from "react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Search, ArrowRight, CloudSun, LocateFixed } from "lucide-react";
import { useLoad } from "../hooks/requests";
import { Card } from "../components/Card";
function distanceKm(a, b) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export default function Explore() {
  const [query, set] = useState("");
  const [position, locate] = useState(null);
  const [locating, wait] = useState(false);
  const [hint, notify] = useState("");
  function near() {
    if (position) return locate(null);
    const failed = () => {
      notify("Location unavailable. You can still search by area.");
      wait(false);
    };
    if (!navigator.geolocation) return failed();
    wait(true);
    notify("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        locate({ latitude: coords.latitude, longitude: coords.longitude });
        wait(false);
      },
      failed,
      { timeout: 8000, maximumAge: 60000 },
    );
  }
  const [list, , pending] = useLoad(endpoints.search(query));
  const data = position
    ? list
        ?.map((t) => ({ ...t, km: distanceKm(position, t) }))
        .sort((a, b) => a.km - b.km)
    : list;
  return (
    <>
      <section className="hero">
        <div className="art" aria-hidden="true">
          <div className="field">
            <i />
            <i />
            <div className="circle" />
          </div>
        </div>
        <div className="relative">
          <span className="eyebrow">
            <CloudSun size={19} /> Hourly rain forecasts
          </span>
          <h1>
            Find your turf<span>.</span>
          </h1>
          <p>Check the weather and book your next game.</p>
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              set(e.target.q.value.trim());
            }}
          >
            <Search size={21} />
            <input
              name="q"
              aria-label="Search turfs"
              maxLength="120"
              placeholder="Turf, sport or location"
              type="search"
              onChange={(e) => {
                if (!e.target.value) set("");
              }}
            />
            <button className="btn">Search</button>
          </form>
        </div>
      </section>
      <div className="row mb-5">
        <h2>{query ? "Results for “" + query + "”" : "Explore turfs"}</h2>
        <div className="row">
          {data && (
            <p>
              {data.length} ground{data.length !== 1 && "s"}
            </p>
          )}
          <button
            disabled={locating}
            aria-pressed={!!position}
            onClick={near}
            className="outline flex gap-2 items-center"
          >
            <LocateFixed size={16} />
            {position
              ? "Clear distance sort"
              : locating
                ? "Locating…"
                : "Near me"}
          </button>
        </div>
      </div>
      {hint && <p role="status">{hint}</p>}
      {!data ? (
        pending
      ) : data.length ? (
        <div className="cards">
          {data.map((t) => (
            <Card t={t} key={t._id} />
          ))}
        </div>
      ) : (
        <section className="card p-8 text-center">
          <h3>{query ? "No matches" : "No active turfs yet"}</h3>
          {query ? (
            <p>Try a different sport or area.</p>
          ) : (
            <Link to={pages.owner} className="link">
              List your turf <ArrowRight size={17} />
            </Link>
          )}
        </section>
      )}
    </>
  );
}

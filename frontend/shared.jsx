import React, { useState, useEffect, createContext } from "react";
import { CloudRain, Sun, MapPin, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
export const Session = createContext();
export const money = (p) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: p % 100 ? 2 : 0,
  }).format(p / 100);
export const day = (n = 0) =>
  new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
export const dateTime = (t) =>
  new Date(t).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const interval = (s) =>
  dateTime(s.startTime) +
  " – " +
  (dateTime(s.endTime).split(",")[0] === dateTime(s.startTime).split(",")[0]
    ? dateTime(s.endTime).split(",").at(-1)
    : dateTime(s.endTime));
export async function api(path, body, method = body ? "POST" : "GET") {
  const token = sessionStorage.token;
  const res = await fetch(import.meta.env.VITE_API_BASE_URL + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  let data;
  try {
    data = await res.json();
  } catch {
    throw Error("Service unavailable. Please retry.");
  }
  if (res.status === 401 && token && data.code === "SESSION") {
    sessionStorage.removeItem("token");
    window.location.replace("/login?expired=1");
  }
  if (!res.ok)
    throw Object.assign(Error(data.message), data, { status: res.status });
  return data;
}
export function useLoad(path) {
  const [state, set] = useState({}),
    [n, bump] = useState(0);
  useEffect(() => {
    let active = true;
    if (path)
      api(path)
        .then((data) => {
          if (active) set({ path, n, data });
        })
        .catch((e) => {
          if (active) set({ path, n, error: e.message });
        });
    return () => {
      active = false;
    };
  }, [path, n]);
  const retry = () => bump((x) => x + 1);
  const current = state.path === path && state.n === n;
  return [
    current ? state.data : null,
    retry,
    current && state.error ? (
      <div className="notice">
        {state.error} <button onClick={retry}>Retry</button>
      </div>
    ) : (
      <p role="status">Loading…</p>
    ),
  ];
}
export function useAction() {
  const [busy, set] = useState(false),
    [error, show] = useState("");
  async function run(fn) {
    if (busy) return;
    set(true);
    show("");
    try {
      await fn();
    } catch (e) {
      show(e.message);
    } finally {
      set(false);
    }
  }
  return [
    run,
    busy,
    error && (
      <p className="notice" role="alert">
        {error}
      </p>
    ),
    show,
  ];
}
export function Rain({ p }) {
  const Icon = p == null || p >= 30 ? CloudRain : Sun;
  return (
    <small
      className={p == null ? "" : p >= 60 ? "high" : p >= 30 ? "mid" : "low"}
    >
      <Icon size={16} />
      {p == null
        ? "Forecast unavailable"
        : p +
          "% · " +
          (p >= 60 ? "High" : p >= 30 ? "Moderate" : "Low") +
          " rain risk"}
    </small>
  );
}
export function Card({ t, children }) {
  const [broken, set] = useState(false);
  return (
    <article className="card overflow-hidden">
      <div className="photo">
        {t.imageUrl && !broken ? (
          <img
            src={t.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => set(true)}
          />
        ) : (
          <div className="pitch" />
        )}
      </div>
      <div className="p-5">
        <small>
          {t.sport} {!t.isActive && " · Inactive"}{" "}
          {t.km != null && " · ≈ " + t.km.toFixed(1) + " km"}
        </small>
        <h2>{t.name}</h2>
        <p className="flex gap-2">
          <MapPin size={18} className="shrink-0" />
          {t.address}
        </p>
        <div className="row mt-5">
          <b>{money(t.pricePerHour)} / hr</b>
          {children || (
            <Link className="btn" to={"/turf/" + t._id}>
              View slots <ArrowUpRight size={18} />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

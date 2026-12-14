import React, { useState, useContext, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { Search, ArrowRight, CloudSun, LocateFixed } from "lucide-react";
import { api, Session, Card, useLoad, useAction } from "./shared";
import { Details, History } from "./play";
import Owner from "./owner";
import "./styles.css";

function distanceKm(a, b) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
function Explore() {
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
  const [list, , pending] = useLoad(
    "/turfs?search=" + encodeURIComponent(query),
  );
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
            <Link to="/owner" className="link">
              List your turf <ArrowRight size={17} />
            </Link>
          )}
        </section>
      )}
    </>
  );
}
function Auth({ register }) {
  const { user, setUser } = useContext(Session);
  const [run, busy, error] = useAction();
  const location = useLocation();
  if (user) return <Navigate to={location.state?.from || "/"} replace />;
  return (
    <form
      className="compact card"
      onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target));
        run(async () => {
          const r = await api(
            register ? "/auth/register" : "/auth/login",
            body,
          );
          sessionStorage.token = r.token;
          setUser(r.user);
        });
      }}
    >
      <h2>{register ? "Create account" : "Sign in"}</h2>
      {location.search.includes("expired") && (
        <p>Your session expired. Sign in again.</p>
      )}
      {register && (
        <label>
          Name
          <input name="name" required maxLength="80" />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          required
          minLength="8"
          autoComplete={register ? "new-password" : "current-password"}
        />
      </label>
      <p>At least 8 characters, up to 72 bytes.</p>
      {error}
      <button className="btn" disabled={busy}>
        {busy ? "Please wait…" : register ? "Sign up" : "Sign in"}
      </button>
      <Link
        className="link"
        state={location.state}
        to={register ? "/login" : "/register"}
      >
        {register ? "Already registered? Sign in" : "New here? Create account"}
      </Link>
    </form>
  );
}
function App() {
  const [user, setUser] = useState(sessionStorage.token ? undefined : null);
  const nav = useNavigate(),
    location = useLocation();
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (sessionStorage.token)
      api("/auth/me")
        .then(setUser)
        .catch(() => fail(true));
  }, []);
  if (user === undefined)
    return (
      <main>
        {failed ? (
          <button onClick={() => window.location.reload()}>
            Connection failed. Retry
          </button>
        ) : (
          "Loading…"
        )}
      </main>
    );
  const protect = (page) =>
    user ? (
      page
    ) : (
      <Navigate to="/login" state={{ from: location.pathname }} replace />
    );
  return (
    <Session.Provider value={{ user, setUser }}>
      <header>
        <nav className="row">
          <Link to="/" className="logo">
            Turf<span>Up</span>
          </Link>
          <div className="links">
            <NavLink to="/">Explore</NavLink>
            <NavLink to="/bookings">My Bookings</NavLink>
            <NavLink to="/owner">
              {user?.isOwner ? "Owner Dashboard" : "Become a Turf Owner"}
            </NavLink>
          </div>
          {user ? (
            <button
              className="outline"
              onClick={() => {
                sessionStorage.removeItem("token");
                setUser(null);
                nav("/");
              }}
            >
              Sign out
            </button>
          ) : (
            <Link to="/login" className="btn">
              Sign in
            </Link>
          )}
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Explore />} />
          <Route path="/login" element={<Auth />} />
          <Route path="/register" element={<Auth register />} />
          <Route path="/owner" element={protect(<Owner />)} />
          <Route path="/bookings" element={protect(<History />)} />
          <Route path="/turf/:id" element={<Details />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
      <footer className="row">
        <span>TurfUp · All times IST · Simulated payments</span>
        <span>
          Weather by <a href="https://open-meteo.com/">Open-Meteo</a> and{" "}
          <a href="https://www.weatherapi.com/">WeatherAPI.com</a> · ©{" "}
          <a href="https://www.openstreetmap.org/copyright">
            OpenStreetMap contributors
          </a>
          {" · "}Powered by <a href="https://www.geoapify.com/">Geoapify</a>
        </span>
      </footer>
    </Session.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);

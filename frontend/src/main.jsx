import { pages, links, endpoints } from "./config/urls";
import React, { useState, useEffect } from "react";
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
import { Session } from "./context/Session";
import { api } from "./services/api";
import Explore from "./pages/Explore";
import Auth from "./pages/Auth";
import { Details } from "./pages/Details";
import { History } from "./pages/History";
import Owner from "./pages/Owner";
import "./styles.css";
function App() {
  const [user, setUser] = useState(sessionStorage.token ? undefined : null);
  const nav = useNavigate(),
    location = useLocation();
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (sessionStorage.token)
      api(endpoints.me)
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
      <Navigate to={pages.login} state={{ from: location.pathname }} replace />
    );
  return (
    <Session.Provider value={{ user, setUser }}>
      <header>
        <nav className="row">
          <Link to={pages.home} className="logo">
            Turf<span>Up</span>
          </Link>
          <div className="links">
            <NavLink to={pages.home}>Explore</NavLink>
            <NavLink to={pages.bookings}>My Bookings</NavLink>
            <NavLink to={pages.owner}>
              {user?.isOwner ? "Owner Dashboard" : "Become a Turf Owner"}
            </NavLink>
          </div>
          {user ? (
            <button
              className="outline"
              onClick={() => {
                sessionStorage.removeItem("token");
                setUser(null);
                nav(pages.home);
              }}
            >
              Sign out
            </button>
          ) : (
            <Link to={pages.login} className="btn">
              Sign in
            </Link>
          )}
        </nav>
      </header>
      <main>
        <Routes>
          <Route path={pages.home} element={<Explore />} />
          <Route path={pages.login} element={<Auth />} />
          <Route path={pages.register} element={<Auth register />} />
          <Route path={pages.owner} element={protect(<Owner />)} />
          <Route path={pages.bookings} element={protect(<History />)} />
          <Route path={pages.details} element={<Details />} />
          <Route path="*" element={<Navigate to={pages.home} />} />
        </Routes>
      </main>
      <footer className="row">
        <span>TurfUp · All times IST · Simulated payments</span>
        <span>
          Weather by <a href={links.openMeteo}>Open-Meteo</a> and{" "}
          <a href={links.weatherApi}>WeatherAPI.com</a> · ©{" "}
          <a href={links.osm}>OpenStreetMap contributors</a>
          {" · "}Powered by <a href={links.geoapify}>Geoapify</a>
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

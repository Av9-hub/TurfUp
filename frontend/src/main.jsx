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

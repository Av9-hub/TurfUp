import { pages, endpoints } from "../config/urls";
import React from "react";
import { useContext } from "react";
import { Link, useLocation, Navigate } from "react-router-dom";
import { Session } from "../context/Session";
import { api } from "../services/api";
import { useAction } from "../hooks/requests";
export default function Auth({ register }) {
  const { user, setUser } = useContext(Session);
  const [run, busy, error] = useAction();
  const location = useLocation();
  if (user) return <Navigate to={location.state?.from || pages.home} replace />;
  return (
    <form
      className="compact card"
      onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target));
        run(async () => {
          const r = await api(
            register ? endpoints.register : endpoints.login,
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
          <input
            name="name"
            required
            maxLength="80"
            autoComplete="name"
            onInput={({ currentTarget: input }) => {
              const valid =
                /\p{L}/u.test(input.value) && !/\p{N}/u.test(input.value);
              input.setCustomValidity(
                valid ? "" : "Enter a name with letters and no numbers.",
              );
            }}
          />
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
        to={register ? pages.login : pages.register}
      >
        {register ? "Already registered? Sign in" : "New here? Create account"}
      </Link>
    </form>
  );
}

import React, { useState, useEffect } from "react";
import { api } from "../services/api";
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

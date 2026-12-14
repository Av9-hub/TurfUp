import React from "react";
import { CloudRain, Sun } from "lucide-react";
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

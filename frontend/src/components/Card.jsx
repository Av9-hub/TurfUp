import { pages } from "../config/urls";
import React from "react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, ArrowUpRight } from "lucide-react";
import { money } from "../utils/format";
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
            <Link className="btn" to={pages.turf(t._id)}>
              View slots <ArrowUpRight size={18} />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

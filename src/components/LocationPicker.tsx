import { useState, type KeyboardEvent } from "react";
import { api, errorMessage } from "../api/client";
import type { GeoPoint } from "../api/types";

export type PickedLocation = { lat: number; lng: number; label?: string };

type Place = { label: string; displayName: string; lat: number; lng: number };

export function fromGeoPoint(p?: GeoPoint | null): PickedLocation | null {
  if (!p?.coordinates || p.coordinates.length !== 2) return null;
  return { lng: p.coordinates[0]!, lat: p.coordinates[1]!, label: p.label };
}

export function mapLink(loc: { lat: number; lng: number }): string {
  return `https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=16/${loc.lat}/${loc.lng}`;
}

/** Accepts "26.8467, 80.9462" (what Google Maps / OSM copy) and returns lat/lng, or null. */
function parseCoords(text: string): PickedLocation | null {
  const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

/**
 * Work location for a provider: the centre of the 5 km radius used to show
 * customers which services are available near them.
 */
export function LocationPicker({ value, onChange }: { value: PickedLocation | null; onChange: (v: PickedLocation | null) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    const q = query.trim();
    if (q.length < 3) return;
    const coords = parseCoords(q);
    if (coords) {
      onChange({ ...coords, label: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` });
      setQuery("");
      setResults(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setResults(await api.get<Place[]>("/admin/geo/search", { q }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    // Enter searches instead of submitting the surrounding form.
    if (e.key === "Enter") {
      e.preventDefault();
      void search();
    }
  }

  return (
    <div className="location-picker">
      {value ? (
        <div className="callout callout-green location-current">
          <div>
            <strong>📍 {value.label ?? "Pinned location"}</strong>
            <div className="small muted">
              {value.lat.toFixed(5)}, {value.lng.toFixed(5)} ·{" "}
              <a className="link" href={mapLink(value)} target="_blank" rel="noreferrer">
                View on map ↗
              </a>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>
            Remove
          </button>
        </div>
      ) : (
        <div className="callout callout-orange">
          <div className="small">
            <strong>No location yet.</strong> Customers near this provider won't see their services until it's set.
          </div>
        </div>
      )}

      <div className="location-search">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKey}
          placeholder='Search an address, e.g. "Gomti Nagar, Lucknow" — or paste "26.85, 80.94"'
        />
        <button type="button" className="btn btn-ghost" onClick={search} disabled={busy || query.trim().length < 3}>
          {busy ? "Searching…" : value ? "Change" : "Find"}
        </button>
      </div>
      {error && <div className="small" style={{ color: "var(--red)" }}>{error}</div>}
      {results && (
        <div className="location-results">
          {results.length === 0 && <div className="small muted">No places found. Try adding the city or PIN code.</div>}
          {results.map((r) => (
            <button
              type="button"
              key={`${r.lat},${r.lng}`}
              className="location-result"
              onClick={() => {
                onChange({ lat: r.lat, lng: r.lng, label: r.label });
                setResults(null);
                setQuery("");
              }}
            >
              <strong>{r.label}</strong>
              <span className="small muted">{r.displayName}</span>
            </button>
          ))}
          <div className="small muted">Search by © OpenStreetMap contributors</div>
        </div>
      )}
    </div>
  );
}

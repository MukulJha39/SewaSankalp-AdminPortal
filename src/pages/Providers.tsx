import { useMemo, useState, type FormEvent } from "react";
import { fromGeoPoint, LocationPicker, mapLink, type PickedLocation } from "../components/LocationPicker";
import { api, errorMessage } from "../api/client";
import type { Provider, Service } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";
import { useAsync } from "../hooks/useAsync";
import { Avatar, EmptyState, ErrorState, Field, Modal, PageHeader, Spinner, Toggle } from "../components/ui";

export function ProvidersPage() {
  const { can } = useAuth();
  const canManage = can("providers.manage");
  const toast = useToast();
  const [service, setService] = useState("");
  const [status, setStatus] = useState<"active" | "inactive" | "all">("active");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Provider | "new" | null>(null);

  const services = useAsync(() => api.get<Service[]>("/admin/services"), []);
  const providers = useAsync(() => api.get<Provider[]>("/admin/providers", { service, status }), [service, status]);
  const serviceName = useMemo(() => new Map((services.data ?? []).map((s) => [s.slug, `${s.icon} ${s.name.en}`])), [services.data]);

  const term = q.trim().toLowerCase();
  const visible = (providers.data ?? []).filter(
    (p) => !term || p.name.toLowerCase().includes(term) || p.phone.includes(term) || p.localities.some((l) => l.includes(term)),
  );

  async function toggleActive(p: Provider) {
    try {
      const updated = await api.patch<Provider>(`/admin/providers/${p._id}`, { isActive: !p.isActive });
      providers.setData((list) => list?.map((x) => (x._id === p._id ? updated : x)) ?? null);
      toast.success(`${p.name} ${updated.isActive ? "activated" : "deactivated"}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Service providers"
        subtitle="The local professionals you assign to customer requests."
        actions={
          canManage && (
            <button className="btn btn-primary" onClick={() => setEditing("new")}>
              + Add provider
            </button>
          )
        }
      />
      <div className="toolbar">
        <div className="tabs">
          {(["active", "inactive", "all"] as const).map((s) => (
            <button key={s} className={`tab ${status === s ? "active" : ""}`} onClick={() => setStatus(s)}>
              {s[0]!.toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <select value={service} onChange={(e) => setService(e.target.value)} aria-label="Filter by service">
            <option value="">All services</option>
            {services.data?.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.icon} {s.name.en}
              </option>
            ))}
          </select>
          <input className="search-input" type="search" placeholder="Search name, phone or area" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {providers.error && <ErrorState message={providers.error} onRetry={providers.reload} />}
      {providers.loading && !providers.data && <Spinner />}
      {providers.data && visible.length === 0 && (
        <EmptyState icon="⚒" title="No providers found">
          {canManage ? "Add your first provider to start assigning requests." : "Try a different filter."}
        </EmptyState>
      )}
      <div className="card-grid">
        {visible.map((p) => (
          <article key={p._id} className={`card provider-card ${p.isActive ? "" : "inactive"}`}>
            <div className="provider-top">
              <Avatar name={p.name} tone={p.isActive ? "green" : "ink"} />
              <div className="grow">
                <strong>{p.name}</strong>
                <div className="muted small">
                  <a className="link" href={`tel:${p.phone}`}>
                    {p.phone}
                  </a>{" "}
                  · ★ {p.rating.toFixed(1)} · {p.experienceYears} yrs
                </div>
              </div>
              {canManage && <Toggle checked={p.isActive} onChange={() => toggleActive(p)} label={`${p.name} active`} />}
            </div>
            <div className="chips">
              {p.services.map((s) => (
                <span key={s} className="chip chip-blue">
                  {serviceName.get(s) ?? s}
                </span>
              ))}
            </div>
            <div className="muted small">
              <strong>Areas:</strong> {p.localities.length ? p.localities.join(", ") : "Not set"}
            </div>
            <div className="muted small">
              <strong>Location:</strong>{" "}
              {(() => {
                const loc = fromGeoPoint(p.location);
                return loc ? (
                  <a className="link" href={mapLink(loc)} target="_blank" rel="noreferrer">
                    📍 {loc.label ?? `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`}
                  </a>
                ) : (
                  <span className="chip chip-orange">Not set · hidden from nearby search</span>
                );
              })()}
            </div>
            {p.notes && <p className="small">{p.notes}</p>}
            {canManage && (
              <div className="card-actions">
                <button className="btn btn-ghost btn-sm" onClick={() => setEditing(p)}>
                  Edit
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      {editing && (
        <ProviderForm
          provider={editing === "new" ? null : editing}
          services={services.data ?? []}
          onClose={() => setEditing(null)}
          onSaved={(saved, isNew) => {
            providers.setData((list) => (isNew ? [saved, ...(list ?? [])] : (list ?? []).map((x) => (x._id === saved._id ? saved : x))));
            setEditing(null);
            toast.success(isNew ? `${saved.name} added` : "Changes saved");
          }}
        />
      )}
    </>
  );
}

function ProviderForm({
  provider,
  services,
  onClose,
  onSaved,
}: {
  provider: Provider | null;
  services: Service[];
  onClose: () => void;
  onSaved: (p: Provider, isNew: boolean) => void;
}) {
  const [name, setName] = useState(provider?.name ?? "");
  const [phone, setPhone] = useState(provider?.phone ?? "");
  const [chosen, setChosen] = useState<string[]>(provider?.services ?? []);
  const [areas, setAreas] = useState((provider?.localities ?? []).join(", "));
  const [experience, setExperience] = useState(String(provider?.experienceYears ?? 0));
  const [rating, setRating] = useState(String(provider?.rating ?? 0));
  const [notes, setNotes] = useState(provider?.notes ?? "");
  const [location, setLocation] = useState<PickedLocation | null>(fromGeoPoint(provider?.location));
  const [locationChanged, setLocationChanged] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      name,
      phone,
      services: chosen,
      localities: areas.split(",").map((a) => a.trim()).filter(Boolean),
      experienceYears: Number(experience) || 0,
      rating: Number(rating) || 0,
      notes,
      // Only send when edited, so saving other fields keeps the original GPS details.
      ...(locationChanged || !provider ? { location } : {}),
    };
    try {
      const saved = provider
        ? await api.patch<Provider>(`/admin/providers/${provider._id}`, body)
        : await api.post<Provider>("/admin/providers", body);
      onSaved(saved, !provider);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={provider ? `Edit ${provider.name}` : "Add a service provider"}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" form="provider-form" disabled={busy || chosen.length === 0}>
            {busy ? "Saving…" : provider ? "Save changes" : "Add provider"}
          </button>
        </>
      }
    >
      <form id="provider-form" className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="form-row">
          <Field label="Full name">
            <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </Field>
          <Field label="Mobile number">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} required inputMode="tel" placeholder="98765 43210" />
          </Field>
        </div>
        <Field label="Services they offer" hint="Pick everything this person can do.">
          <div className="chips">
            {services.map((s) => {
              const on = chosen.includes(s.slug);
              return (
                <button
                  type="button"
                  key={s.slug}
                  className={`chip chip-btn ${on ? "chip-active" : ""}`}
                  aria-pressed={on}
                  onClick={() => setChosen((c) => (on ? c.filter((x) => x !== s.slug) : [...c, s.slug]))}
                >
                  {s.icon} {s.name.en}
                </button>
              );
            })}
          </div>
        </Field>
        <Field label="Areas covered" hint="Separate with commas. Used to suggest the nearest provider for a request.">
          <input value={areas} onChange={(e) => setAreas(e.target.value)} placeholder="Gomti Nagar, Indira Nagar" />
        </Field>
        <Field label="Work location" hint="Customers within 5 km of this point see this provider's services on the website.">
          <LocationPicker
            value={location}
            onChange={(v) => {
              setLocation(v);
              setLocationChanged(true);
            }}
          />
        </Field>
        <div className="form-row">
          <Field label="Experience (years)">
            <input type="number" min={0} max={60} value={experience} onChange={(e) => setExperience(e.target.value)} />
          </Field>
          <Field label="Rating (0–5)">
            <input type="number" min={0} max={5} step={0.1} value={rating} onChange={(e) => setRating(e.target.value)} />
          </Field>
        </div>
        <Field label="Notes (optional)">
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
        </Field>
      </form>
    </Modal>
  );
}

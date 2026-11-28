import { useState, type FormEvent } from "react";
import { api, errorMessage } from "../api/client";
import type { Service } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";
import { useAsync } from "../hooks/useAsync";
import { ErrorState, Field, Modal, PageHeader, Spinner, Toggle } from "../components/ui";

const CATEGORY: Record<Service["category"], string> = { home: "At home", building: "Building & repair", daily: "Daily work" };

export function ServicesPage() {
  const { can } = useAuth();
  const canManage = can("services.manage");
  const toast = useToast();
  const services = useAsync(() => api.get<Service[]>("/admin/services"), []);
  const [editing, setEditing] = useState<Service | null>(null);

  async function toggle(s: Service) {
    try {
      const updated = await api.patch<Service>(`/admin/services/${s._id}`, { isActive: !s.isActive });
      services.setData((l) => l?.map((x) => (x._id === s._id ? updated : x)) ?? null);
      toast.success(`${s.name.en} is now ${updated.isActive ? "visible" : "hidden"} on the website`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader title="Services" subtitle="What customers can book on the website. Changes show up on the site within seconds." />
      {services.error && <ErrorState message={services.error} onRetry={services.reload} />}
      {!services.data && services.loading && <Spinner />}
      {services.data && (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Rating</th>
                  <th>On website</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {services.data.map((s) => (
                  <tr key={s._id} className={s.isActive ? "" : "row-muted"}>
                    <td>
                      <span className="svc-icon">{s.icon}</span> <strong>{s.name.en}</strong> <span className="muted">· {s.name.hi}</span>
                      <div className="muted small">{s.description.en}</div>
                    </td>
                    <td>{CATEGORY[s.category]}</td>
                    <td>₹{s.price}</td>
                    <td>★ {s.rating.toFixed(1)}</td>
                    <td>
                      {canManage ? (
                        <Toggle checked={s.isActive} onChange={() => toggle(s)} label={`${s.name.en} visible`} />
                      ) : s.isActive ? (
                        "Visible"
                      ) : (
                        "Hidden"
                      )}
                    </td>
                    <td className="right">
                      {canManage && (
                        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(s)}>
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {editing && (
        <ServiceForm
          service={editing}
          onClose={() => setEditing(null)}
          onSaved={(u) => {
            services.setData((l) => l?.map((x) => (x._id === u._id ? u : x)) ?? null);
            setEditing(null);
            toast.success("Service updated");
          }}
        />
      )}
    </>
  );
}

function ServiceForm({ service, onClose, onSaved }: { service: Service; onClose: () => void; onSaved: (s: Service) => void }) {
  const [price, setPrice] = useState(String(service.price));
  const [nameEn, setNameEn] = useState(service.name.en);
  const [nameHi, setNameHi] = useState(service.name.hi);
  const [descEn, setDescEn] = useState(service.description.en);
  const [descHi, setDescHi] = useState(service.description.hi);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await api.patch<Service>(`/admin/services/${service._id}`, {
          price: Number(price),
          name: { en: nameEn, hi: nameHi },
          description: { en: descEn, hi: descHi },
        }),
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Edit ${service.icon} ${service.name.en}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" form="service-form" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </>
      }
    >
      <form id="service-form" className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <Field label="Price per visit (₹)" hint="New bookings use the new price. Existing bookings keep the price they were booked at.">
          <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} required />
        </Field>
        <div className="form-row">
          <Field label="Name (English)">
            <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
          </Field>
          <Field label="Name (Hindi)">
            <input value={nameHi} onChange={(e) => setNameHi(e.target.value)} required lang="hi" />
          </Field>
        </div>
        <div className="form-row">
          <Field label="Description (English)">
            <input value={descEn} onChange={(e) => setDescEn(e.target.value)} required />
          </Field>
          <Field label="Description (Hindi)">
            <input value={descHi} onChange={(e) => setDescHi(e.target.value)} required lang="hi" />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

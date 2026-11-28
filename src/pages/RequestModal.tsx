import { useState } from "react";
import { fromGeoPoint, mapLink } from "../components/LocationPicker";
import { ApiError, api, errorMessage } from "../api/client";
import type { Booking, ProviderSuggestion } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";
import { useAsync } from "../hooks/useAsync";
import { Avatar, ErrorState, formatDateTime, formatDay, Modal, PaymentBadge, SLOT_LABEL, Spinner, StatusBadge, STATUS_LABEL } from "../components/ui";

type Mode = "view" | "assign" | "reject";

export function RequestModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: (b: Booking) => void }) {
  const { can } = useAuth();
  const toast = useToast();
  const canAct = can("bookings.approve");
  const req = useAsync(() => api.get<Booking>(`/admin/bookings/${id}`), [id]);
  const b = req.data;

  const [mode, setMode] = useState<Mode>("view");
  const [busy, setBusy] = useState(false);

  function done(updated: Booking, message: string) {
    req.setData(updated);
    onChanged(updated);
    setMode("view");
    toast.success(message);
  }

  const [checking, setChecking] = useState(false);
  /** Asks Razorpay directly (for when the customer paid but the page/webhook didn't report it). */
  async function checkPayment() {
    setChecking(true);
    try {
      const updated = await api.post<Booking>(`/admin/bookings/${id}/payment/check`);
      req.setData(updated);
      onChanged(updated);
      if (updated.payment?.status === "paid") toast.success("Payment found: the fee is paid");
      else toast.error("No successful payment on Razorpay yet");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setChecking(false);
    }
  }

  async function complete() {
    setBusy(true);
    try {
      done(await api.post<Booking>(`/admin/bookings/${id}/complete`), "Marked as completed");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const title = b ? `${b.service.name.en} for ${b.customer.name}` : "Request";
  return (
    <Modal
      wide
      title={title}
      subtitle={
        b && (
          <>
            <StatusBadge status={b.status} /> <PaymentBadge payment={b.payment} /> <span className="muted">{b.reference}</span>
          </>
        )
      }
      onClose={onClose}
    >
      {req.error && <ErrorState message={req.error} onRetry={req.reload} />}
      {!b && req.loading && <Spinner />}
      {b && (
        <div className="request">
          <div className="detail-grid">
            <Detail label="Customer" value={b.customer.name} />
            <Detail
              label="Phone"
              value={
                <a href={`tel:${b.customer.phone}`} className="link">
                  {b.customer.phone}
                </a>
              }
            />
            <Detail
              label="Area"
              value={(() => {
                const loc = fromGeoPoint(b.customer.location);
                return loc ? (
                  <>
                    {b.customer.locality}{" "}
                    <a className="link small" href={mapLink(loc)} target="_blank" rel="noreferrer" title="Shared from the customer's phone">
                      📍 map
                    </a>
                  </>
                ) : (
                  b.customer.locality
                );
              })()}
            />
            <Detail label="Prefers" value={b.language === "hi" ? "Hindi" : "English"} />
            <Detail label="Date" value={formatDay(b.scheduledDate)} />
            <Detail label="Time" value={SLOT_LABEL[b.timeSlot]} />
            <Detail label="Service" value={`${b.service.name.en} (${b.service.name.hi})`} />
            <Detail label="Price" value={`₹${b.service.price} / visit`} />
          </div>

          {b.payment && (
            <div className={`callout ${b.payment.status === "paid" ? "callout-green" : "callout-orange"}`}>
              <div>
                <strong>
                  {b.payment.status === "paid"
                    ? `Booking fee paid · ₹${b.payment.amount}`
                    : `Booking fee not paid yet · ₹${b.payment.amount} due`}
                </strong>
                <div className="small">
                  Platform fee ₹{b.payment.platformFee} + convenience fee ₹{b.payment.convenienceFee}
                  {b.payment.status === "paid" ? (
                    <>
                      {" "}· {b.payment.method ? `${b.payment.method.toUpperCase()} · ` : ""}
                      {formatDateTime(b.payment.paidAt)} · <span className="muted">{b.payment.razorpayPaymentId}</span>
                    </>
                  ) : (
                    " · You can confirm this booking once the customer pays."
                  )}
                </div>
              </div>
              {b.payment.status !== "paid" && b.payment.razorpayOrderId && (
                <button className="btn btn-ghost btn-sm" onClick={checkPayment} disabled={checking}>
                  {checking ? "Checking…" : "↻ Check payment"}
                </button>
              )}
            </div>
          )}

          {b.assignment && (
            <div className="callout callout-blue">
              <Avatar name={b.assignment.name} tone="green" />
              <div>
                <strong>Assigned to {b.assignment.name}</strong>
                <div className="muted small">
                  <a className="link" href={`tel:${b.assignment.phone}`}>
                    {b.assignment.phone}
                  </a>{" "}
                  · by {b.assignment.assignedByName}, {formatDateTime(b.assignment.assignedAt)}
                </div>
              </div>
            </div>
          )}
          {b.status === "rejected" && b.rejectionReason && (
            <div className="callout callout-red">
              <div>
                <strong>Rejected</strong>
                <div className="small">{b.rejectionReason}</div>
              </div>
            </div>
          )}
          {b.adminNote && (
            <p className="note">
              <strong>Note:</strong> {b.adminNote}
            </p>
          )}

          {canAct && mode === "view" && (b.status === "pending" || b.status === "approved") && (
            <div className="action-bar">
              <button
                className="btn btn-primary"
                onClick={() => setMode("assign")}
                disabled={b.payment?.status === "unpaid"}
                title={b.payment?.status === "unpaid" ? "Waiting for the customer to pay the booking fee" : undefined}
              >
                {b.status === "pending" ? "✓ Approve & assign provider" : "⇄ Reassign provider"}
              </button>
              {b.status === "approved" && (
                <button className="btn btn-success" onClick={complete} disabled={busy}>
                  ✔ Mark completed
                </button>
              )}
              <button className="btn btn-danger-ghost" onClick={() => setMode("reject")}>
                Reject
              </button>
            </div>
          )}

          {mode === "assign" && <AssignPanel booking={b} onCancel={() => setMode("view")} onDone={(u) => done(u, `Approved and assigned to ${u.assignment?.name}`)} />}
          {mode === "reject" && <RejectPanel booking={b} onCancel={() => setMode("view")} onDone={(u) => done(u, "Request rejected")} />}

          {!!b.history?.length && (
            <div className="timeline">
              <h3>Activity</h3>
              <ol>
                {[...b.history].reverse().map((h, i) => (
                  <li key={i}>
                    <span className={`dot dot-${h.status}`} />
                    <div>
                      <strong>{STATUS_LABEL[h.status]}</strong> <span className="muted small">by {h.byName ?? "—"} · {formatDateTime(h.at)}</span>
                      {h.note && <div className="small">{h.note}</div>}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="detail">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function AssignPanel({ booking, onCancel, onDone }: { booking: Booking; onCancel: () => void; onDone: (b: Booking) => void }) {
  const toast = useToast();
  const suggestions = useAsync(() => api.get<ProviderSuggestion[]>(`/admin/bookings/${booking._id}/suggestions`), [booking._id]);
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [clash, setClash] = useState<string | null>(null);

  const list = suggestions.data ?? [];
  const chosen = selected ?? list.find((p) => !p.busy && !p.isCurrent)?._id ?? null;

  async function approve(force = false) {
    if (!chosen) return;
    setBusy(true);
    setClash(null);
    try {
      onDone(await api.post<Booking>(`/admin/bookings/${booking._id}/approve`, { providerId: chosen, note: note || undefined, force }));
    } catch (err) {
      if (err instanceof ApiError && err.code === "PROVIDER_BUSY") setClash(err.message);
      else toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h3>Choose a {booking.service.name.en.toLowerCase()}</h3>
        <span className="muted small">Best matches first: free in this slot, covers the area, fewest upcoming jobs</span>
      </div>
      {suggestions.error && <ErrorState message={suggestions.error} onRetry={suggestions.reload} />}
      {suggestions.loading && <Spinner label="Finding providers…" />}
      {!suggestions.loading && list.length === 0 && (
        <div className="callout callout-red">
          <div>
            <strong>No active providers offer this service yet.</strong>
            <div className="small">Add one on the Service providers page, then come back.</div>
          </div>
        </div>
      )}
      <div className="provider-options" role="radiogroup">
        {list.map((p) => (
          <button
            type="button"
            role="radio"
            aria-checked={chosen === p._id}
            key={p._id}
            className={`provider-option ${chosen === p._id ? "selected" : ""} ${p.busy ? "is-busy" : ""}`}
            onClick={() => setSelected(p._id)}
          >
            <Avatar name={p.name} tone={p.busy ? "ink" : "green"} />
            <span className="po-main">
              <strong>{p.name}</strong>
              <span className="muted small">
                ★ {p.rating.toFixed(1)} · {p.experienceYears} yrs · {p.phone}
              </span>
              <span className="chips">
                {p.isCurrent && <span className="chip chip-blue">Currently assigned</span>}
                {p.distanceKm !== null ? (
                  <span className={`chip ${p.localityMatch ? "chip-green" : "chip-orange"}`}>{p.distanceKm} km away</span>
                ) : (
                  p.localityMatch && <span className="chip chip-green">Covers {booking.customer.locality}</span>
                )}
                {p.busy ? <span className="chip chip-red">Busy this slot</span> : <span className="chip">Free this slot</span>}
                <span className="chip">{p.upcomingJobs} upcoming job{p.upcomingJobs === 1 ? "" : "s"}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
      {list.length > 0 && (
        <>
          <label className="field">
            <span className="field-label">Note for the team (optional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Customer asked to call before arriving" maxLength={500} />
          </label>
          {clash && (
            <div className="callout callout-orange">
              <div>
                <strong>{clash}.</strong>
                <div className="small">You can still assign them if you've confirmed they can manage both jobs.</div>
              </div>
              <button className="btn btn-sm btn-primary" onClick={() => approve(true)} disabled={busy}>
                Assign anyway
              </button>
            </div>
          )}
          <div className="action-bar">
            <button className="btn btn-primary" onClick={() => approve(false)} disabled={!chosen || busy}>
              {busy ? "Saving…" : booking.status === "pending" ? "Approve & assign" : "Reassign"}
            </button>
            <button className="btn btn-ghost" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const REJECT_REASONS = ["No provider available in this area", "Customer could not be reached", "Duplicate request", "Service not offered at this location"];

function RejectPanel({ booking, onCancel, onDone }: { booking: Booking; onCancel: () => void; onDone: (b: Booking) => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function reject() {
    setBusy(true);
    try {
      onDone(await api.post<Booking>(`/admin/bookings/${booking._id}/reject`, { reason }));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel panel-danger">
      <h3>Reject this request?</h3>
      <div className="chips">
        {REJECT_REASONS.map((r) => (
          <button type="button" key={r} className={`chip chip-btn ${reason === r ? "chip-active" : ""}`} onClick={() => setReason(r)}>
            {r}
          </button>
        ))}
      </div>
      <label className="field">
        <span className="field-label">Reason</span>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} placeholder="Pick one above or write your own" />
      </label>
      <div className="action-bar">
        <button className="btn btn-danger" onClick={reject} disabled={busy || reason.trim().length < 3}>
          {busy ? "Rejecting…" : "Reject request"}
        </button>
        <button className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { api } from "../api/client";
import type { Booking, BookingStatus, Page, Service } from "../api/types";
import { useAsync } from "../hooks/useAsync";
import { EmptyState, ErrorState, formatDay, PageHeader, PaymentBadge, SLOT_LABEL, Spinner, StatusBadge, timeAgo } from "../components/ui";
import { RequestModal } from "./RequestModal";

const TABS: { key: BookingStatus | "all"; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "completed", label: "Completed" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

export function RequestsPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") as BookingStatus | "all" | null) ?? "pending";
  const service = params.get("service") ?? "";
  const payment = (params.get("payment") as "paid" | "unpaid" | null) ?? "";
  const q = params.get("q") ?? "";
  const openId = params.get("open");

  const [search, setSearch] = useState(q);
  const [rows, setRows] = useState<Booking[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const services = useAsync(() => api.get<Service[]>("/admin/services"), []);

  const fetchPage = useCallback(
    (after?: string | null) =>
      api.getRaw<Page<Booking>>("/admin/bookings", {
        status: status === "all" ? undefined : status,
        service: service || undefined,
        payment: payment || undefined,
        q: q || undefined,
        cursor: after ?? undefined,
        limit: 25,
      }),
    [status, service, payment, q],
  );

  const first = useAsync(() => fetchPage(), [fetchPage]);
  useEffect(() => {
    if (first.data) {
      setRows(first.data.data);
      setCursor(first.data.page.nextCursor);
    }
  }, [first.data]);

  function update(next: Record<string, string | null>) {
    const p = new URLSearchParams(params);
    for (const [key, v] of Object.entries(next)) {
      if (v) p.set(key, v);
      else p.delete(key);
    }
    // Filter changes go into browser history (Back works); opening/closing the modal doesn't.
    const onlyModal = Object.keys(next).length === 1 && "open" in next;
    setParams(p, { replace: onlyModal });
  }

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const res = await fetchPage(cursor);
      setRows((r) => [...r, ...res.data]);
      setCursor(res.page.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    update({ q: search.trim() || null, status: search.trim() ? "all" : status });
  }

  /** After an approve/reject/complete: update the row, or drop it if it no longer matches the tab. */
  function onChanged(b: Booking) {
    setRows((r) =>
      status !== "all" && b.status !== status ? r.filter((x) => x._id !== b._id) : r.map((x) => (x._id === b._id ? { ...x, ...b } : x)),
    );
  }

  return (
    <>
      <PageHeader
        title="Customer requests"
        subtitle="Bookings made on the website. Approve them by assigning a service provider."
        actions={
          <button className="btn btn-ghost" onClick={first.reload} disabled={first.loading}>
            ↻ Refresh
          </button>
        }
      />

      <div className="toolbar">
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={status === t.key}
              className={`tab ${status === t.key ? "active" : ""}`}
              onClick={() => update({ status: t.key })}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <select value={service} onChange={(e) => update({ service: e.target.value || null })} aria-label="Filter by service">
            <option value="">All services</option>
            {services.data?.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.icon} {s.name.en}
              </option>
            ))}
          </select>
          <select value={payment} onChange={(e) => update({ payment: e.target.value || null })} aria-label="Filter by payment">
            <option value="">All payments</option>
            <option value="paid">Fee paid</option>
            <option value="unpaid">Payment due</option>
          </select>
          <form onSubmit={onSearch} className="search">
            <input
              type="search"
              placeholder="Phone or SS-reference"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (!e.target.value && q) update({ q: null });
              }}
            />
          </form>
        </div>
      </div>

      <section className="card">
        {first.error && <ErrorState message={first.error} onRetry={first.reload} />}
        {first.loading && rows.length === 0 && <Spinner />}
        {!first.loading && !first.error && rows.length === 0 && (
          <EmptyState icon="☰" title={q ? "No requests match your search" : `No ${status === "all" ? "" : status} requests`}>
            {status === "pending" && !q ? "New bookings from the website will show up here." : "Try another filter."}
          </EmptyState>
        )}
        {rows.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Service</th>
                  <th>When</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th>Provider</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b._id} onClick={() => update({ open: b._id })} className="clickable">
                    <td>
                      <strong>{b.customer.name}</strong>
                      <div className="muted small">
                        {b.customer.phone} · {b.customer.locality}
                      </div>
                    </td>
                    <td>
                      {b.service.name.en}
                      <div className="muted small">₹{b.service.price} · {b.reference}</div>
                    </td>
                    <td>
                      {formatDay(b.scheduledDate)}
                      <div className="muted small">{SLOT_LABEL[b.timeSlot]}</div>
                    </td>
                    <td>
                      <StatusBadge status={b.status} />
                      <div className="muted small">{timeAgo(b.createdAt)}</div>
                    </td>
                    <td>
                      {b.payment ? (
                        <>
                          <PaymentBadge payment={b.payment} />
                          {b.payment.status === "paid" && (b.payment.method || b.payment.paidAt) && (
                            <div className="muted small">
                              {[b.payment.method?.toUpperCase(), b.payment.paidAt && timeAgo(b.payment.paidAt)].filter(Boolean).join(" · ")}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>{b.assignment ? b.assignment.name : <span className="muted">—</span>}</td>
                    <td className="right">
                      <button className="btn btn-sm btn-ghost">{b.status === "pending" ? "Review →" : "Open →"}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {cursor && (
          <div className="load-more">
            <button className="btn btn-ghost" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          </div>
        )}
      </section>

      {openId && <RequestModal id={openId} onClose={() => update({ open: null })} onChanged={onChanged} />}
    </>
  );
}

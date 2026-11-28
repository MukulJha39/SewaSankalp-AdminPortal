import { Link } from "react-router";
import { api } from "../api/client";
import type { Stats } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../hooks/useAsync";
import { ErrorState, formatDay, PageHeader, SLOT_LABEL, Spinner, timeAgo } from "../components/ui";

export function DashboardPage() {
  const { me, can } = useAuth();
  const { data, loading, error, reload } = useAsync(() => api.get<Stats>("/admin/stats"), []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader
        title={`${greeting}, ${me?.name.split(" ")[0]}`}
        subtitle="Here's what's happening with customer requests."
        actions={
          <button className="btn btn-ghost" onClick={reload} disabled={loading}>
            ↻ Refresh
          </button>
        }
      />
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && loading && <Spinner />}
      {data && (
        <>
          <div className="stat-grid">
            <StatCard
              tone="orange"
              label="Waiting for approval"
              value={data.bookings.byStatus.pending}
              hint={data.bookings.byStatus.pending ? "Needs your attention" : "All caught up"}
              to={can("bookings.view") ? "/requests?status=pending" : undefined}
            />
            <StatCard tone="blue" label="Approved & assigned" value={data.bookings.byStatus.approved} hint="Provider on the way" to={can("bookings.view") ? "/requests?status=approved" : undefined} />
            <StatCard tone="green" label="Completed" value={data.bookings.byStatus.completed} hint={`${data.bookings.byStatus.rejected} rejected`} to={can("bookings.view") ? "/requests?status=completed" : undefined} />
            <StatCard tone="ink" label="New today" value={data.bookings.today} hint={`${data.bookings.total} requests in total`} />
          </div>

          <div className="dash-grid">
            <section className="card">
              <div className="card-head">
                <h2>Latest pending requests</h2>
                {can("bookings.view") && (
                  <Link to="/requests?status=pending" className="link">
                    View all →
                  </Link>
                )}
              </div>
              {!can("bookings.view") ? (
                <p className="muted pad">Your role can't view request details.</p>
              ) : data.recentPending.length === 0 ? (
                <p className="muted pad">🎉 No pending requests right now.</p>
              ) : (
                <ul className="list">
                  {data.recentPending.map((b) => (
                    <li key={b._id}>
                      <Link to={`/requests?status=pending&open=${b._id}`} className="list-row">
                        <span className="list-main">
                          <strong>{b.customer.name}</strong>
                          <span className="muted">
                            {b.service.name.en} · {b.customer.locality}
                          </span>
                        </span>
                        <span className="list-side">
                          <span>{formatDay(b.scheduledDate)}</span>
                          <span className="muted small">{SLOT_LABEL[b.timeSlot].split(" ·")[0]} · {timeAgo(b.createdAt)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <div className="card-head">
                <h2>Requests by service</h2>
                <span className="muted small">Last 30 days</span>
              </div>
              {data.requestsByService30d.length === 0 ? (
                <p className="muted pad">No requests yet.</p>
              ) : (
                <ul className="bars">
                  {data.requestsByService30d.map((s) => {
                    const max = data.requestsByService30d[0]!.count;
                    return (
                      <li key={s.slug}>
                        <span className="bar-label">{s.name}</span>
                        <span className="bar-track">
                          <span className="bar-fill" style={{ width: `${(s.count / max) * 100}%` }} />
                        </span>
                        <span className="bar-value">{s.count}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="mini-stats">
                <div>
                  <strong>{data.activeProviders}</strong>
                  <span>active providers</span>
                </div>
                <div>
                  <strong>{data.activeServices}</strong>
                  <span>live services</span>
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}

function StatCard({ label, value, hint, tone, to }: { label: string; value: number; hint: string; tone: string; to?: string }) {
  const body = (
    <>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value.toLocaleString("en-IN")}</strong>
      <span className="stat-hint">{hint}</span>
    </>
  );
  return to ? (
    <Link to={to} className={`stat stat-${tone} stat-link`}>
      {body}
    </Link>
  ) : (
    <div className={`stat stat-${tone}`}>{body}</div>
  );
}

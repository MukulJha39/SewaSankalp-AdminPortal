import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { fromGeoPoint, mapLink } from "../components/LocationPicker";
import { useSearchParams } from "react-router";
import { api, errorMessage, getBlob } from "../api/client";
import type { ApplicationStatus, DocumentKind, Page, ProviderApplication } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";
import { useAsync } from "../hooks/useAsync";
import { EmptyState, ErrorState, formatDateTime, Modal, PageHeader, Spinner, timeAgo } from "../components/ui";

export const APPLICATION_LABEL: Record<ApplicationStatus, string> = {
  submitted: "New · to review",
  pending: "Pending · needs changes",
  approved: "Approved",
  rejected: "Rejected",
};

const TABS: { key: ApplicationStatus | "all"; label: string }[] = [
  { key: "submitted", label: "To review" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

/** "Electrician (इलेक्ट्रीशियन)", or the applicant's own words flagged as not in the catalog. */
function serviceLabel(a: ProviderApplication): { text: string; other: boolean } | null {
  if (a.service?.name) return { text: `${a.service.name.en} (${a.service.name.hi})`, other: false };
  if (a.service?.other) return { text: a.service.other, other: true };
  return null;
}

const DOC_LABEL: Record<DocumentKind, string> = {
  aadhaarFront: "Aadhaar · front",
  aadhaarBack: "Aadhaar · back",
  selfie: "Selfie",
};

function ApplicationBadge({ status }: { status: ApplicationStatus }) {
  return <span className={`badge badge-app-${status}`}>{APPLICATION_LABEL[status]}</span>;
}

export function ApplicationsPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") as ApplicationStatus | "all" | null) ?? "submitted";
  const q = params.get("q") ?? "";
  const openId = params.get("open");

  const [search, setSearch] = useState(q);
  const [rows, setRows] = useState<ProviderApplication[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const counts = useAsync(() => api.get<Record<ApplicationStatus, number>>("/admin/provider-applications/counts"), []);

  const fetchPage = useCallback(
    (after?: string | null) =>
      api.getRaw<Page<ProviderApplication>>("/admin/provider-applications", {
        status: status === "all" ? undefined : status,
        q: q || undefined,
        cursor: after ?? undefined,
        limit: 25,
      }),
    [status, q],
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

  function onChanged(a: ProviderApplication) {
    setRows((r) =>
      status !== "all" && a.status !== status ? r.filter((x) => x._id !== a._id) : r.map((x) => (x._id === a._id ? { ...x, ...a } : x)),
    );
    void counts.reload();
  }

  function refresh() {
    void first.reload();
    void counts.reload();
  }

  return (
    <>
      <PageHeader
        title="Provider applications"
        subtitle="People who applied on the website to work as service providers. Check their Aadhaar and selfie, then decide."
        actions={
          <button className="btn btn-ghost" onClick={refresh} disabled={first.loading}>
            ↻ Refresh
          </button>
        }
      />

      <div className="toolbar">
        <div className="tabs" role="tablist">
          {TABS.map((t) => {
            const n = t.key !== "all" ? counts.data?.[t.key] : undefined;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={status === t.key}
                className={`tab ${status === t.key ? "active" : ""}`}
                onClick={() => update({ status: t.key })}
              >
                {t.label}
                {!!n && <span className="tab-count">{n}</span>}
              </button>
            );
          })}
        </div>
        <div className="toolbar-right">
          <form onSubmit={onSearch} className="search">
            <input
              type="search"
              placeholder="Phone or name"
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
          <EmptyState icon="✎" title={q ? "No applications match your search" : "Nothing here"}>
            {status === "submitted" && !q ? "New applications from the website will show up here." : "Try another tab."}
          </EmptyState>
        )}
        {rows.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Service</th>
                  <th>Address</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a._id} onClick={() => update({ open: a._id })} className="clickable">
                    <td>
                      <strong>{a.name}</strong>
                      <div className="muted small">{a.phone}</div>
                    </td>
                    <td>
                      {(() => {
                        const s = serviceLabel(a);
                        if (!s) return <span className="muted">—</span>;
                        return s.other ? (
                          <>
                            {s.text} <span className="chip chip-orange">Other</span>
                          </>
                        ) : (
                          a.service?.name?.en
                        );
                      })()}
                    </td>
                    <td className="cell-clip">{a.address}</td>
                    <td>
                      <ApplicationBadge status={a.status} />
                      {a.submissionCount > 1 && <div className="muted small">Resubmitted ×{a.submissionCount - 1}</div>}
                    </td>
                    <td>{timeAgo(a.submittedAt)}</td>
                    <td className="right">
                      <button className="btn btn-sm btn-ghost">{a.status === "submitted" ? "Review →" : "Open →"}</button>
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

      {openId && <ApplicationModal id={openId} onClose={() => update({ open: null })} onChanged={onChanged} />}
    </>
  );
}

/* ------------------------------------------------------------ detail + review */

type Decision = "approved" | "pending" | "rejected";

const REMARK_SUGGESTIONS: Record<Exclude<Decision, "approved">, string[]> = {
  pending: [
    "Aadhaar photo is blurry. Please upload a clear photo.",
    "Aadhaar front and back don't match. Please upload both sides of the same card.",
    "Selfie is not clear. Please take a selfie in good light, face clearly visible.",
    "Please write your complete address with village/locality and PIN code.",
  ],
  rejected: [
    "Name on Aadhaar does not match the name you entered.",
    "Selfie does not match the Aadhaar photo.",
    "We are not onboarding providers in your area yet.",
  ],
};

function ApplicationModal({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: (a: ProviderApplication) => void;
}) {
  const { can } = useAuth();
  const toast = useToast();
  const req = useAsync(() => api.get<ProviderApplication>(`/admin/provider-applications/${id}`), [id]);
  const a = req.data;
  const canReview = can("applications.review") && (a?.status === "submitted" || a?.status === "pending");

  const [decision, setDecision] = useState<Decision | null>(null);
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!decision) return;
    setBusy(true);
    try {
      const updated = await api.post<ProviderApplication>(`/admin/provider-applications/${id}/review`, {
        decision,
        remark: remark.trim() || undefined,
      });
      req.setData(updated);
      onChanged(updated);
      setDecision(null);
      setRemark("");
      toast.success(
        decision === "approved"
          ? `${updated.name} approved and added to service providers`
          : decision === "pending"
            ? "Marked pending. The applicant will see your remark."
            : "Application rejected. The applicant will see your remark.",
      );
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      wide
      title={a ? a.name : "Application"}
      subtitle={a && <ApplicationBadge status={a.status} />}
      onClose={onClose}
    >
      {req.error && <ErrorState message={req.error} onRetry={req.reload} />}
      {!a && req.loading && <Spinner />}
      {a && (
        <div className="request">
          <div className="detail-grid">
            <Detail label="Name" value={a.name} />
            <Detail label="Phone" value={<a className="link" href={`tel:${a.phone}`}>{a.phone}</a>} />
            <Detail label="Submitted" value={formatDateTime(a.submittedAt)} />
            <Detail label="Prefers" value={a.language === "hi" ? "Hindi" : "English"} />
          </div>
          <div className="detail detail-wide">
            <span>Wants to provide</span>
            <strong>
              {serviceLabel(a)?.text ?? "—"}
              {serviceLabel(a)?.other && <span className="chip chip-orange" style={{ marginLeft: 8 }}>Not in catalog</span>}
            </strong>
          </div>
          <div className="detail detail-wide">
            <span>Address</span>
            <strong>{a.address}</strong>
          </div>
          <div className="detail detail-wide">
            <span>Work location (shared from their phone)</span>
            <strong>
              {(() => {
                const loc = fromGeoPoint(a.location);
                return loc ? (
                  <a className="link" href={mapLink(loc)} target="_blank" rel="noreferrer">
                    📍 {loc.label ?? `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`} — view on map ↗
                  </a>
                ) : (
                  <span className="muted">Not shared. After approving, set it on the Service providers page.</span>
                );
              })()}
            </strong>
          </div>

          <div className="doc-grid">
            {(Object.keys(DOC_LABEL) as DocumentKind[]).map((kind) => (
              <DocImage key={`${kind}-${a.documents[kind]?.uploadedAt}`} appId={a._id} kind={kind} />
            ))}
          </div>

          {a.remark && (a.status === "pending" || a.status === "rejected") && (
            <div className={`callout ${a.status === "rejected" ? "callout-red" : "callout-orange"}`}>
              <div>
                <strong>Remark sent to applicant</strong>
                <div className="small">{a.remark}</div>
              </div>
            </div>
          )}
          {a.status === "approved" && (
            <div className="callout callout-green">
              <div>
                <strong>Approved{a.reviewedByName ? ` by ${a.reviewedByName}` : ""}</strong>
                <div className="small">
                  Added to Service providers. Open that page to set their services and areas so they can be assigned jobs.
                </div>
              </div>
            </div>
          )}

          {canReview && !decision && (
            <div className="action-bar">
              <button className="btn btn-success" onClick={() => setDecision("approved")}>✓ Approve</button>
              <button className="btn btn-ghost" onClick={() => setDecision("pending")}>⏸ Pending · ask for changes</button>
              <button className="btn btn-danger-ghost" onClick={() => setDecision("rejected")}>Reject</button>
            </div>
          )}

          {decision && (
            <div className={`panel ${decision === "rejected" ? "panel-danger" : ""}`}>
              <h3>
                {decision === "approved"
                  ? "Approve this applicant?"
                  : decision === "pending"
                    ? "Put on hold and ask for changes"
                    : "Reject this application?"}
              </h3>
              {decision === "approved" ? (
                <p className="small muted">
                  They'll be added to Service providers
                  {a.service?.slug ? ` with ${a.service.name?.en ?? a.service.slug} as their service` : ""}. Then set the areas they cover
                  {a.service?.other ? ` and pick the closest catalog service (they asked for "${a.service.other}")` : ""}.
                </p>
              ) : (
                <>
                  <div className="chips">
                    {REMARK_SUGGESTIONS[decision].map((r) => (
                      <button type="button" key={r} className={`chip chip-btn ${remark === r ? "chip-active" : ""}`} onClick={() => setRemark(r)}>
                        {r}
                      </button>
                    ))}
                  </div>
                  <label className="field">
                    <span className="field-label">Remark for the applicant (they will see this)</span>
                    <textarea
                      value={remark}
                      onChange={(e) => setRemark(e.target.value)}
                      rows={3}
                      maxLength={500}
                      placeholder="What should they fix before submitting again?"
                    />
                  </label>
                </>
              )}
              <div className="action-bar">
                <button
                  className={`btn ${decision === "approved" ? "btn-success" : decision === "rejected" ? "btn-danger" : "btn-primary"}`}
                  onClick={submit}
                  disabled={busy || (decision !== "approved" && remark.trim().length < 5)}
                >
                  {busy ? "Saving…" : decision === "approved" ? "Approve" : decision === "pending" ? "Send remark · mark pending" : "Reject application"}
                </button>
                <button className="btn btn-ghost" onClick={() => { setDecision(null); setRemark(""); }}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {!!a.history?.length && (
            <div className="timeline">
              <h3>Activity</h3>
              <ol>
                {[...a.history].reverse().map((h, i) => (
                  <li key={i}>
                    <span className={`dot dot-app-${h.status}`} />
                    <div>
                      <strong>{h.status === "submitted" ? (i === a.history!.length - 1 ? "Applied" : "Resubmitted") : APPLICATION_LABEL[h.status]}</strong>{" "}
                      <span className="muted small">
                        {h.byName ? `by ${h.byName} · ` : "by applicant · "}
                        {formatDateTime(h.at)}
                      </span>
                      {h.remark && <div className="small">{h.remark}</div>}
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

/** Loads a protected photo with the admin token and shows it; click to open full size. */
function DocImage({ appId, kind }: { appId: string; kind: DocumentKind }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    getBlob(`/admin/provider-applications/${appId}/documents/${kind}`)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [appId, kind]);

  return (
    <figure className="doc-tile">
      <div className="doc-frame">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer" title="Open full size">
            <img src={url} alt={DOC_LABEL[kind]} />
          </a>
        ) : error ? (
          <span className="small" style={{ color: "var(--red)" }}>{error}</span>
        ) : (
          <span className="spinner" aria-label="Loading photo" />
        )}
      </div>
      <figcaption>{DOC_LABEL[kind]}</figcaption>
    </figure>
  );
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="detail">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

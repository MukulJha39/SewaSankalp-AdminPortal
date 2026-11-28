import { useEffect, useState } from "react";
import { api, errorMessage } from "../api/client";
import type { Permission, PermissionGroup, Role } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";
import { useAsync } from "../hooks/useAsync";
import { EmptyState, ErrorState, Field, Modal, PageHeader, Spinner } from "../components/ui";

type Draft = { _id?: string; name: string; description: string; permissions: Permission[] };

export function RolesPage() {
  const { can, me, refresh } = useAuth();
  const canManage = can("roles.manage");
  const toast = useToast();
  const catalog = useAsync(() => api.get<PermissionGroup[]>("/admin/permissions"), []);
  const roles = useAsync(() => api.get<Role[]>("/admin/roles"), []);
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const list = roles.data ?? [];
  const selected = selectedId === "new" ? null : list.find((r) => r._id === selectedId) ?? null;

  // Select the first role once loaded.
  useEffect(() => {
    if (!selectedId && list.length) setSelectedId(list[0]!._id);
  }, [list, selectedId]);

  function resetDraft() {
    if (selectedId === "new") setDraft({ name: "", description: "", permissions: ["dashboard.view"] });
    else if (selected) setDraft({ _id: selected._id, name: selected.name, description: selected.description, permissions: [...selected.permissions] });
  }

  // Reset the editor whenever the selection changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(resetDraft, [selectedId, selected]);

  const locked = !canManage || Boolean(selected?.isSystem || selected?.isSuperAdmin);
  const dirty =
    draft &&
    (selectedId === "new" ||
      (selected &&
        (draft.name !== selected.name ||
          draft.description !== selected.description ||
          [...draft.permissions].sort().join() !== [...selected.permissions].sort().join())));

  /** Non-super admins can only grant what they hold themselves (the API enforces this too). */
  const canGrant = (p: Permission) => Boolean(me?.isSuperAdmin || me?.permissions.includes(p));

  function togglePerm(p: Permission, on: boolean) {
    setDraft((d) => d && { ...d, permissions: on ? [...new Set([...d.permissions, p])] : d.permissions.filter((x) => x !== p) });
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      const body = { name: draft.name, description: draft.description, permissions: draft.permissions };
      const saved = draft._id ? await api.patch<Role>(`/admin/roles/${draft._id}`, body) : await api.post<Role>("/admin/roles", body);
      roles.setData((l) => (draft._id ? (l ?? []).map((r) => (r._id === saved._id ? saved : r)) : [...(l ?? []), saved]));
      setSelectedId(saved._id);
      toast.success(draft._id ? "Role updated — changes apply to its members right away" : `Role "${saved.name}" created`);
      if (saved._id === me?.roleId) void refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!selected) return;
    try {
      await api.del(`/admin/roles/${selected._id}`);
      roles.setData((l) => (l ?? []).filter((r) => r._id !== selected._id));
      setSelectedId(null);
      toast.success(`Role "${selected.name}" deleted`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setConfirmDelete(false);
    }
  }

  if (roles.error || catalog.error) return <ErrorState message={(roles.error ?? catalog.error)!} onRetry={() => { roles.reload(); catalog.reload(); }} />;
  if (!roles.data || !catalog.data) return <Spinner />;

  return (
    <>
      <PageHeader
        title="Roles & permissions"
        subtitle="A role is a set of permissions. Give each team member one role."
        actions={
          canManage && (
            <button className="btn btn-primary" onClick={() => setSelectedId("new")}>
              + New role
            </button>
          )
        }
      />
      <div className="roles-layout">
        <aside className="role-list">
          {list.map((r) => (
            <button key={r._id} className={`role-item ${selectedId === r._id ? "active" : ""}`} onClick={() => setSelectedId(r._id)}>
              <span className="role-name">
                {r.isSuperAdmin && <span aria-hidden="true">★ </span>}
                {r.name}
              </span>
              <span className="muted small">
                {r.isSuperAdmin ? "All permissions" : `${r.permissions.length} permission${r.permissions.length === 1 ? "" : "s"}`} · {r.memberCount} member
                {r.memberCount === 1 ? "" : "s"}
              </span>
            </button>
          ))}
          {selectedId === "new" && (
            <div className="role-item active">
              <span className="role-name">New role</span>
              <span className="muted small">Not saved yet</span>
            </div>
          )}
        </aside>

        <section className="card role-editor">
          {!draft ? (
            <EmptyState title="Pick a role to see its permissions" />
          ) : (
            <>
              {selected?.isSuperAdmin && (
                <div className="callout callout-orange">
                  <div>
                    <strong>★ Super Admin has full access by default.</strong>
                    <div className="small">This built-in role always includes every permission, including ones added in future. It can't be edited or deleted.</div>
                  </div>
                </div>
              )}
              {!canManage && !selected?.isSuperAdmin && (
                <div className="callout callout-blue">
                  <div className="small">You can view roles but not change them.</div>
                </div>
              )}
              <div className="form-row">
                <Field label="Role name">
                  <input value={draft.name} disabled={locked} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Field Coordinator" maxLength={50} />
                </Field>
                <Field label="Description">
                  <input value={draft.description} disabled={locked} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="What does this role do?" maxLength={200} />
                </Field>
              </div>

              <div className="perm-groups">
                {catalog.data.map((g) => {
                  const keys = g.items.map((i) => i.key);
                  const allOn = keys.every((k) => draft.permissions.includes(k));
                  return (
                    <div className="perm-group" key={g.group}>
                      <div className="perm-group-head">
                        <h3>{g.group}</h3>
                        {!locked && (
                          <button
                            type="button"
                            className="link-btn small"
                            onClick={() => keys.filter(canGrant).forEach((k) => togglePerm(k, !allOn))}
                          >
                            {allOn ? "Clear" : "Select all"}
                          </button>
                        )}
                      </div>
                      {g.items.map((p) => {
                        const grantable = canGrant(p.key);
                        return (
                          <label key={p.key} className={`perm ${locked || !grantable ? "perm-disabled" : ""}`} title={!grantable ? "You can't grant a permission you don't have yourself" : undefined}>
                            <input
                              type="checkbox"
                              checked={draft.permissions.includes(p.key)}
                              disabled={locked || (!grantable && !draft.permissions.includes(p.key))}
                              onChange={(e) => togglePerm(p.key, e.target.checked)}
                            />
                            <span>
                              <strong>{p.label}</strong>
                              <span className="muted small">{p.description}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {!locked && (
                <div className="action-bar sticky-actions">
                  <button className="btn btn-primary" onClick={save} disabled={saving || !dirty || draft.name.trim().length < 2}>
                    {saving ? "Saving…" : selectedId === "new" ? "Create role" : "Save changes"}
                  </button>
                  {selectedId === "new" ? (
                    <button className="btn btn-ghost" onClick={() => setSelectedId(list[0]?._id ?? null)}>
                      Cancel
                    </button>
                  ) : (
                    dirty && (
                      <button className="btn btn-ghost" onClick={resetDraft}>
                        Discard changes
                      </button>
                    )
                  )}
                  <span className="grow" />
                  {selected && (
                    <button
                      className="btn btn-danger-ghost"
                      onClick={() => setConfirmDelete(true)}
                      disabled={selected.memberCount > 0}
                      title={selected.memberCount > 0 ? "Move its members to another role first" : undefined}
                    >
                      Delete role
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {confirmDelete && selected && (
        <Modal
          title={`Delete "${selected.name}"?`}
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
                Keep it
              </button>
              <button className="btn btn-danger" onClick={remove}>
                Delete role
              </button>
            </>
          }
        >
          <p>This can't be undone. No members currently have this role.</p>
        </Modal>
      )}
    </>
  );
}

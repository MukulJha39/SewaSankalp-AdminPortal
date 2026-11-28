import { useState, type FormEvent } from "react";
import { api, errorMessage } from "../api/client";
import type { Member, Role } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";
import { useAsync } from "../hooks/useAsync";
import { Avatar, ErrorState, Field, formatDateTime, Modal, PageHeader, Spinner } from "../components/ui";

function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function MembersPage() {
  const { can, me } = useAuth();
  const canManage = can("members.manage");
  const toast = useToast();
  const members = useAsync(() => api.get<Member[]>("/admin/members"), []);
  // Roles are only needed to add/edit members.
  const roles = useAsync(() => (canManage ? api.get<Role[]>("/admin/roles") : Promise.resolve([] as Role[])), [canManage]);
  const [editing, setEditing] = useState<Member | "new" | null>(null);

  /** Roles this admin may hand out: Super Admin only by Super Admins; others only if within your own permissions. */
  const assignable = (roles.data ?? []).filter(
    (r) => me?.isSuperAdmin || (!r.isSuperAdmin && r.permissions.every((p) => me?.permissions.includes(p))),
  );

  const canEdit = (m: Member) => canManage && (me?.isSuperAdmin || !m.role?.isSuperAdmin);

  return (
    <>
      <PageHeader
        title="Members"
        subtitle="People who can sign in to this admin panel. What they can do depends on their role."
        actions={
          canManage && (
            <button className="btn btn-primary" onClick={() => setEditing("new")}>
              + Add member
            </button>
          )
        }
      />
      {members.error && <ErrorState message={members.error} onRetry={members.reload} />}
      {!members.data && members.loading && <Spinner />}
      {members.data && (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last sign-in</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {members.data.map((m) => (
                  <tr key={m._id} className={m.isActive ? "" : "row-muted"}>
                    <td>
                      <div className="member-cell">
                        <Avatar name={m.name} tone={m.role?.isSuperAdmin ? "orange" : "ink"} />
                        <div>
                          <strong>{m.name}</strong> {m._id === me?.id && <span className="chip">You</span>}
                          <div className="muted small">{m.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {m.role ? (
                        <span className={`chip ${m.role.isSuperAdmin ? "chip-orange" : "chip-blue"}`}>
                          {m.role.isSuperAdmin && "★ "}
                          {m.role.name}
                        </span>
                      ) : (
                        <span className="muted">No role</span>
                      )}
                    </td>
                    <td>{m.isActive ? <span className="badge badge-completed">Active</span> : <span className="badge badge-rejected">Deactivated</span>}</td>
                    <td className="muted">{m.lastLoginAt ? formatDateTime(m.lastLoginAt) : "Never"}</td>
                    <td className="right">
                      {canEdit(m) && (
                        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(m)}>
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
        <MemberForm
          member={editing === "new" ? null : editing}
          roles={assignable}
          isSelf={editing !== "new" && editing._id === me?.id}
          onClose={() => setEditing(null)}
          onSaved={(saved, isNew) => {
            members.setData((l) => (isNew ? [...(l ?? []), saved] : (l ?? []).map((x) => (x._id === saved._id ? saved : x))));
            setEditing(null);
            toast.success(isNew ? `${saved.name} added. Share their password with them securely.` : "Member updated");
          }}
        />
      )}
    </>
  );
}

function MemberForm({
  member,
  roles,
  isSelf,
  onClose,
  onSaved,
}: {
  member: Member | null;
  roles: Role[];
  isSelf: boolean;
  onClose: () => void;
  onSaved: (m: Member, isNew: boolean) => void;
}) {
  const [name, setName] = useState(member?.name ?? "");
  const [email, setEmail] = useState(member?.email ?? "");
  const [roleId, setRoleId] = useState(member?.role?._id ?? roles.find((r) => !r.isSuperAdmin)?._id ?? "");
  const [password, setPassword] = useState(member ? "" : generatePassword());
  const [isActive, setIsActive] = useState(member?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const role = roles.find((r) => r._id === roleId);
  // A member's current role might not be one you're allowed to assign; still show it.
  const roleOptions = member?.role && !roles.some((r) => r._id === member.role!._id) ? [{ ...member.role, description: "", permissions: [], isSystem: false, memberCount: 0 } as Role, ...roles] : roles;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (member) {
        const body: Record<string, unknown> = { name };
        if (!isSelf) {
          if (roleId !== member.role?._id) body.roleId = roleId;
          if (isActive !== member.isActive) body.isActive = isActive;
        }
        if (password) body.password = password;
        onSaved(await api.patch<Member>(`/admin/members/${member._id}`, body), false);
      } else {
        onSaved(await api.post<Member>("/admin/members", { name, email, password, roleId }), true);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the password is visible to copy by hand */
    }
  }

  return (
    <Modal
      title={member ? `Edit ${member.name}` : "Add a team member"}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" form="member-form" disabled={busy || !roleId}>
            {busy ? "Saving…" : member ? "Save changes" : "Add member"}
          </button>
        </>
      }
    >
      <form id="member-form" className="form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="form-row">
          <Field label="Full name">
            <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </Field>
          <Field label="Email (used to sign in)">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={Boolean(member)} />
          </Field>
        </div>

        <Field label="Role" hint={isSelf ? "You can't change your own role." : role?.description || undefined}>
          <select value={roleId} onChange={(e) => setRoleId(e.target.value)} disabled={isSelf} required>
            <option value="" disabled>
              Choose a role
            </option>
            {roleOptions.map((r) => (
              <option key={r._id} value={r._id}>
                {r.isSuperAdmin ? "★ " : ""}
                {r.name}
                {r.isSuperAdmin ? " — full access" : ` — ${r.permissions.length} permissions`}
              </option>
            ))}
          </select>
        </Field>
        {role?.isSuperAdmin && !isSelf && (
          <div className="callout callout-orange">
            <div className="small">
              <strong>Super Admin</strong> gives full access, including managing members and roles.
            </div>
          </div>
        )}

        <Field label={member ? "Reset password (optional)" : "Temporary password"} hint="At least 10 characters. Share it with them privately; they can change it later.">
          <div className="input-with-action">
            <input value={password} onChange={(e) => setPassword(e.target.value)} minLength={member && !password ? 0 : 10} required={!member} placeholder={member ? "Leave empty to keep current" : ""} />
            <button type="button" className="link-btn" onClick={() => setPassword(generatePassword())}>
              Generate
            </button>
            {password && (
              <button type="button" className="link-btn" onClick={copy}>
                {copied ? "Copied ✓" : "Copy"}
              </button>
            )}
          </div>
        </Field>

        {member && !isSelf && (
          <label className="check">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <span>
              <strong>Account active</strong>
              <span className="muted small"> Deactivated members are signed out immediately and can't sign in.</span>
            </span>
          </label>
        )}
      </form>
    </Modal>
  );
}

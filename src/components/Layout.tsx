import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { useAuth } from "../auth/AuthContext";
import type { Permission } from "../api/types";
import { Avatar } from "./ui";

type NavItem = { to: string; label: string; icon: string; perms: Permission[] };

export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Overview",
    items: [{ to: "/", label: "Dashboard", icon: "◫", perms: ["dashboard.view"] }],
  },
  {
    section: "Operations",
    items: [
      { to: "/requests", label: "Customer requests", icon: "☰", perms: ["bookings.view"] },
      { to: "/providers", label: "Service providers", icon: "⚒", perms: ["providers.view"] },
      { to: "/applications", label: "Provider applications", icon: "✎", perms: ["applications.view"] },
      { to: "/services", label: "Services", icon: "✦", perms: ["services.view"] },
    ],
  },
  {
    section: "Team & access",
    items: [
      { to: "/members", label: "Members", icon: "☺", perms: ["members.view", "members.manage"] },
      { to: "/roles", label: "Roles & permissions", icon: "⚿", perms: ["roles.view"] },
    ],
  },
];

export function Layout() {
  const { me, logout, can } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const [lastPath, setLastPath] = useState(location.pathname);
  // Close the mobile menu after navigating.
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setOpen(false);
  }

  return (
    <div className="shell">
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <img src="/sewa-sankalp-logo.png" alt="" />
          <div>
            <strong>Sewa Sankalp</strong>
            <span>Admin panel</span>
          </div>
        </div>
        <nav>
          {NAV.map((group) => {
            const items = group.items.filter((i) => can(...i.perms));
            if (!items.length) return null;
            return (
              <div className="nav-group" key={group.section}>
                <div className="nav-section">{group.section}</div>
                {items.map((i) => (
                  <NavLink key={i.to} to={i.to} end={i.to === "/"} className="nav-link">
                    <span className="nav-icon" aria-hidden="true">
                      {i.icon}
                    </span>
                    {i.label}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <Avatar name={me?.name ?? "?"} tone={me?.isSuperAdmin ? "orange" : "ink"} />
          <div className="who">
            <strong>{me?.name}</strong>
            <span>{me?.roleName}</span>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={logout} title="Sign out">
            ⏻
          </button>
        </div>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      <div className="main">
        <div className="mobile-bar">
          <button className="btn btn-ghost" onClick={() => setOpen(true)} aria-label="Open menu">
            ☰
          </button>
          <strong>Sewa Sankalp Admin</strong>
        </div>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** First page this member is allowed to see (used after login and for "/" fallback). */
export function firstAllowedPath(can: (...p: Permission[]) => boolean): string | null {
  for (const g of NAV) for (const i of g.items) if (can(...i.perms)) return i.to;
  return null;
}

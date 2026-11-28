import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { useAuth } from "./auth/AuthContext";
import type { Permission } from "./api/types";
import { firstAllowedPath, Layout } from "./components/Layout";
import { EmptyState, Spinner } from "./components/ui";
import { LoginPage } from "./pages/Login";
import { DashboardPage } from "./pages/Dashboard";
import { RequestsPage } from "./pages/Requests";
import { ProvidersPage } from "./pages/Providers";
import { ApplicationsPage } from "./pages/Applications";
import { ServicesPage } from "./pages/Services";
import { MembersPage } from "./pages/Members";
import { RolesPage } from "./pages/Roles";

/** Route-level permission check. The API enforces the same rules; this is just UX. */
function Guard({ perms, children }: { perms: Permission[]; children: ReactNode }) {
  const { can } = useAuth();
  if (can(...perms)) return <>{children}</>;
  return (
    <EmptyState icon="⚿" title="You don't have access to this page">
      Ask a Super Admin to add the right permission to your role.
    </EmptyState>
  );
}

function Home() {
  const { can } = useAuth();
  if (can("dashboard.view")) return <DashboardPage />;
  const first = firstAllowedPath(can);
  if (first && first !== "/") return <Navigate to={first} replace />;
  return (
    <EmptyState icon="⚿" title="Your role has no permissions yet">
      Ask a Super Admin to give your role access to something.
    </EmptyState>
  );
}

export function App() {
  const { me, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner label="Signing you in…" />;
  if (!me) {
    if (location.pathname !== "/login") return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="requests" element={<Guard perms={["bookings.view"]}><RequestsPage /></Guard>} />
        <Route path="providers" element={<Guard perms={["providers.view"]}><ProvidersPage /></Guard>} />
        <Route path="applications" element={<Guard perms={["applications.view"]}><ApplicationsPage /></Guard>} />
        <Route path="services" element={<Guard perms={["services.view"]}><ServicesPage /></Guard>} />
        <Route path="members" element={<Guard perms={["members.view", "members.manage"]}><MembersPage /></Guard>} />
        <Route path="roles" element={<Guard perms={["roles.view"]}><RolesPage /></Guard>} />
        <Route path="*" element={<EmptyState icon="?" title="Page not found" />} />
      </Route>
    </Routes>
  );
}

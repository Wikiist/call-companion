import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { NavLink, Outlet } from "react-router";
import { APP_NAME } from "@/lib/constants";
import { api } from "../../convex/_generated/api";

export function AppLayout() {
  const user = useQuery(api.auth.currentUser);
  const { signOut } = useAuthActions();

  return (
    <div className="space-shell">
      <aside className="space-sidebar" aria-label="App sidebar">
        <NavLink to="/dashboard" className="space-sidebar-title">
          {APP_NAME}
        </NavLink>
        <nav aria-label="Main navigation">
          <NavLink to="/dashboard" className="space-nav-item">
            Dashboard
          </NavLink>
          <NavLink to="/records" className="space-nav-item">
            Records
          </NavLink>
          <NavLink to="/settings" className="space-nav-item">
            Settings
          </NavLink>
        </nav>
        <div className="space-account">
          <span className="space-account-email">{user?.email}</span>
          <button
            type="button"
            className="space-nav-item"
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </div>
      </aside>
      <div className="space-panel">
        <Outlet />
      </div>
    </div>
  );
}

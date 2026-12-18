import { useOutletContext } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import type { DashboardOutletContext } from "../components/DashboardLayout";
import type { UserRole } from "../services/auth.service";
import "./Dashboard.css";

const roleLabels: Record<UserRole, string> = {
  ADMIN: "Administrator",
  HR: "Human Resources",
  EMPLOYEE: "Employee",
};

export default function Dashboard() {
  const { user } = useAuth();
  const { displayName } = useOutletContext<DashboardOutletContext>();
  const roleLabel = user ? roleLabels[user.role] : "Team member";

  return (
    <div className="dashboard-page">
      <section className="dashboard-welcome-card">
        <div>
          <span className="dashboard-eyebrow">YOUR OVERVIEW</span>
          <h2>Welcome back, {displayName}</h2>
          <p>
            Your Termgrid workspace is ready. Use the navigation to access the
            areas available to your role.
          </p>
        </div>
        <span className="dashboard-role-badge">{roleLabel}</span>
      </section>

      <section aria-labelledby="workspace-overview-title" className="dashboard-overview-card">
        <div aria-hidden="true" className="dashboard-overview-icon">
          <svg fill="none" viewBox="0 0 24 24">
            <path
              d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13zM8 8h8M8 12h8M8 16h4"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
            />
          </svg>
        </div>
        <div>
          <h3 id="workspace-overview-title">Your workspace</h3>
          <p>
            This shared dashboard is the starting point for your employee
            management workspace. No statistics or employee records are shown
            until they are available from the system.
          </p>
        </div>
      </section>
    </div>
  );
}

import axios from "axios";
import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import type { DashboardOutletContext } from "../components/DashboardLayout";
import type { UserRole } from "../services/auth.service";
import "./Dashboard.css";

interface AdminDashboardSummary {
  totalEmployees: number;
  activeEmployees: number;
  onboardingInProgress: number;
}

interface HrDashboardSummary {
  presentToday: number;
  absentToday: number;
  pendingOnboarding: number;
}

interface EmployeeDashboardSummary {
  presentDays: number;
  workedHours: number;
  onboardingProgress: {
    completedRequiredTasks: number;
    totalRequiredTasks: number;
    percentage: number;
  };
}

interface ApiResponse<T> {
  data: T;
}

interface ApiErrorResponse {
  error?: unknown;
}

type DashboardSummary =
  | { role: "ADMIN"; summary: AdminDashboardSummary }
  | { role: "HR"; summary: HrDashboardSummary }
  | { role: "EMPLOYEE"; summary: EmployeeDashboardSummary };

type DashboardRequestState =
  | {
      requestKey: string;
      status: "success";
      dashboard: DashboardSummary;
    }
  | {
      requestKey: string;
      status: "error";
      error: string;
    };

interface DashboardKpi {
  label: string;
  value: string;
  supportingText?: string;
}

const roleLabels: Record<UserRole, string> = {
  ADMIN: "Administrator",
  HR: "Human Resources",
  EMPLOYEE: "Employee",
};

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }
  return "We couldn't load your dashboard. Check your connection and try again.";
}

async function loadDashboardSummary(role: UserRole): Promise<DashboardSummary> {
  switch (role) {
    case "ADMIN": {
      const { data } = await api.get<ApiResponse<AdminDashboardSummary>>(
        "/dashboard/summary",
      );
      return { role, summary: data.data };
    }
    case "HR": {
      const { data } = await api.get<ApiResponse<HrDashboardSummary>>(
        "/dashboard/summary",
      );
      return { role, summary: data.data };
    }
    case "EMPLOYEE": {
      const { data } = await api.get<ApiResponse<EmployeeDashboardSummary>>(
        "/dashboard/summary",
      );
      return { role, summary: data.data };
    }
    default:
      throw new Error(`Unsupported dashboard role: ${role}`);
  }
}

function formatNumber(value: number, maximumFractionDigits = 0): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(undefined, { maximumFractionDigits }).format(value);
}

function formatWorkedHours(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0) return "—";

  const totalMinutes = Math.round(hours * 60);
  const wholeHours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;
  if (wholeHours === 0) return `${remainingMinutes} min`;
  if (remainingMinutes === 0) return `${wholeHours} hr`;
  return `${wholeHours} hr ${remainingMinutes} min`;
}

function getKpis(dashboard: DashboardSummary): DashboardKpi[] {
  switch (dashboard.role) {
    case "ADMIN":
      return [
        {
          label: "Total Employees",
          value: formatNumber(dashboard.summary.totalEmployees),
        },
        {
          label: "Active Employees",
          value: formatNumber(dashboard.summary.activeEmployees),
        },
        {
          label: "Onboarding in Progress",
          value: formatNumber(dashboard.summary.onboardingInProgress),
        },
      ];
    case "HR":
      return [
        {
          label: "Present Today",
          value: formatNumber(dashboard.summary.presentToday),
        },
        {
          label: "Absent Today",
          value: formatNumber(dashboard.summary.absentToday),
        },
        {
          label: "Pending Onboarding",
          value: formatNumber(dashboard.summary.pendingOnboarding),
        },
      ];
    case "EMPLOYEE":
      return [
        {
          label: "Present Days",
          value: formatNumber(dashboard.summary.presentDays, 1),
        },
        {
          label: "Worked Hours",
          value: formatWorkedHours(dashboard.summary.workedHours),
        },
        {
          label: "Onboarding Progress",
          value: `${formatNumber(dashboard.summary.onboardingProgress.percentage)}%`,
          supportingText: `${formatNumber(
            dashboard.summary.onboardingProgress.completedRequiredTasks,
          )} / ${formatNumber(
            dashboard.summary.onboardingProgress.totalRequiredTasks,
          )} required tasks completed`,
        },
      ];
  }
}

export default function Dashboard() {
  const { user } = useAuth();
  const { displayName } = useOutletContext<DashboardOutletContext>();
  const roleLabel = user ? roleLabels[user.role] : "Team member";
  const [requestState, setRequestState] = useState<DashboardRequestState | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const role = user?.role;
  const requestKey = `${role ?? "none"}:${retryCount}`;

  useEffect(() => {
    let active = true;

    if (!role) {
      return () => {
        active = false;
      };
    }

    void loadDashboardSummary(role)
      .then((result) => {
        if (active) {
          setRequestState({
            requestKey,
            status: "success",
            dashboard: result,
          });
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setRequestState({
            requestKey,
            status: "error",
            error: getErrorMessage(requestError),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [role, requestKey]);

  const currentRequest =
    requestState?.requestKey === requestKey ? requestState : null;
  const isLoading = Boolean(role) && currentRequest === null;
  const error = currentRequest?.status === "error" ? currentRequest.error : null;
  const visibleDashboard =
    currentRequest?.status === "success" ? currentRequest.dashboard : null;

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

      <section aria-labelledby="dashboard-kpis-title" className="dashboard-kpi-section">
        <div className="dashboard-kpi-heading">
          <div>
            <span className="dashboard-eyebrow">AT A GLANCE</span>
            <h2 id="dashboard-kpis-title">Your key metrics</h2>
          </div>
        </div>

        {isLoading && (
          <div
            aria-label="Loading dashboard metrics"
            className="dashboard-kpi-grid"
            role="status"
          >
            {[0, 1, 2].map((item) => (
              <div
                aria-hidden="true"
                className="dashboard-kpi-card dashboard-kpi-skeleton"
                key={item}
              >
                <span />
                <span />
              </div>
            ))}
          </div>
        )}

        {!isLoading && error && (
          <div className="dashboard-kpi-error" role="alert">
            <p>{error}</p>
            <button onClick={() => setRetryCount((count) => count + 1)} type="button">
              Retry
            </button>
          </div>
        )}

        {!isLoading && !error && visibleDashboard && (
          <div
            aria-label="Dashboard key performance indicators"
            className="dashboard-kpi-grid"
          >
            {getKpis(visibleDashboard).map((kpi) => (
              <article
                aria-label={`${kpi.label}: ${kpi.value}`}
                className="dashboard-kpi-card"
                key={kpi.label}
              >
                <h3>{kpi.label}</h3>
                <p className="dashboard-kpi-value">{kpi.value}</p>
                {kpi.supportingText && (
                  <p className="dashboard-kpi-supporting">{kpi.supportingText}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

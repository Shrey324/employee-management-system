import axios from "axios";
import { useEffect, useState } from "react";
// import { useOutletContext } from "react-router-dom";
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
// import type { DashboardOutletContext } from "../components/DashboardLayout";
import type { UserRole } from "../services/auth.service";
import "./Dashboard.css";

interface EmployeeStatusCount {
  status: "ONBOARDING" | "ACTIVE" | "NOTICE_PERIOD" | "EXITED";
  count: number;
}

interface DepartmentEmployeeCount {
  departmentName: string;
  employeeCount: number;
}

interface AdminDashboardSummary {
  totalEmployees: number;
  activeEmployees: number;
  onboardingInProgress: number;
  presentToday: number;
  absentToday: number;
  openExits: number;
  employeeCountByStatus: EmployeeStatusCount[];
  employeeCountByDepartment: DepartmentEmployeeCount[];
}

interface HrDashboardSummary {
  presentToday: number;
  absentToday: number;
  pendingOnboarding: number;
  onboardingInProgress: number;
  openExits: number;
  employeeCountByStatus: EmployeeStatusCount[];
  employeeCountByDepartment: DepartmentEmployeeCount[];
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

// const roleLabels: Record<UserRole, string> = {
//   ADMIN: "Administrator",
//   HR: "Human Resources",
//   EMPLOYEE: "Employee",
// };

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

const statusChartColors: Record<EmployeeStatusCount["status"], string> = {
  ACTIVE: "#2f8f70",
  ONBOARDING: "#4f75b8",
  NOTICE_PERIOD: "#c99045",
  EXITED: "#9aa5b1",
};

function formatStatusLabel(status: EmployeeStatusCount["status"]): string {
  const labels: Record<EmployeeStatusCount["status"], string> = {
    ONBOARDING: "Onboarding",
    ACTIVE: "Active",
    NOTICE_PERIOD: "Notice period",
    EXITED: "Exited",
  };
  return labels[status];
}

function truncateLabel(value: string, maximumLength = 18): string {
  if (value.length <= maximumLength) return value;
  return `${value.slice(0, maximumLength - 1)}...`;
}

interface ManagementChartsProps {
  summary: AdminDashboardSummary | HrDashboardSummary;
}

function ManagementCharts({ summary }: ManagementChartsProps) {
  const statusData = summary.employeeCountByStatus
    .filter((item) => item.count > 0)
    .map((item) => ({
      status: item.status,
      name: formatStatusLabel(item.status),
      value: item.count,
    }));
  const statusTotal = summary.employeeCountByStatus.reduce(
    (total, item) => total + item.count,
    0,
  );

  const departmentData = summary.employeeCountByDepartment.map((item) => ({
    name: item.departmentName,
    employeeCount: item.employeeCount,
  }));
  const hasAttendanceData =
    summary.presentToday > 0 || summary.absentToday > 0;
  const attendanceTotal = summary.presentToday + summary.absentToday;
  const attendanceRate =
    attendanceTotal === 0
      ? 0
      : Math.round((summary.presentToday / attendanceTotal) * 100);

  return (
    <section aria-labelledby="dashboard-charts-title" className="dashboard-charts-section">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">WORKFORCE INSIGHTS</span>
          <h2 id="dashboard-charts-title">Management overview</h2>
        </div>
        <p>Headcount, structure and today&apos;s attendance at a glance</p>
      </div>

      <div className="dashboard-chart-grid">
        <article className="dashboard-chart-card dashboard-status-card">
          <div className="dashboard-chart-card-heading">
            <div>
              <h3>Employee status</h3>
              <p>Current workforce distribution</p>
            </div>
            <span className="dashboard-chart-kicker">{formatNumber(statusTotal)} total</span>
          </div>
          {statusTotal === 0 ? (
            <div className="dashboard-chart-empty" role="status">
              <span className="dashboard-empty-icon" aria-hidden="true">—</span>
              <span>No employee status records available</span>
            </div>
          ) : (
            <div className="dashboard-status-content">
              <div
                aria-label={`Employee status donut chart for ${statusTotal} employees`}
                className="dashboard-donut-container"
                role="img"
              >
                <ResponsiveContainer height="100%" width="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      innerRadius="68%"
                      nameKey="name"
                      outerRadius="88%"
                      paddingAngle={2}
                      stroke="none"
                    >
                      {statusData.map((item) => (
                        <Cell
                          fill={statusChartColors[item.status]}
                          key={item.status}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        border: "1px solid #dfe7f0",
                        borderRadius: "8px",
                        boxShadow: "0 8px 24px rgba(25,50,80,.10)",
                        fontSize: "12px",
                      }}
                      formatter={(value) => [formatNumber(Number(value)), "Employees"]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="dashboard-donut-centre" aria-hidden="true">
                  <strong>{formatNumber(statusTotal)}</strong>
                  <span>Employees</span>
                </div>
              </div>

              <div className="dashboard-status-legend">
                {summary.employeeCountByStatus.map((item) => {
                  const percentage =
                    statusTotal === 0
                      ? 0
                      : Math.round((item.count / statusTotal) * 100);
                  return (
                    <div className="dashboard-status-row" key={item.status}>
                      <span
                        className="dashboard-status-dot"
                        style={{ backgroundColor: statusChartColors[item.status] }}
                        aria-hidden="true"
                      />
                      <span className="dashboard-status-name">
                        {formatStatusLabel(item.status)}
                      </span>
                      <strong>{formatNumber(item.count)}</strong>
                      <span className="dashboard-status-percent">
                        {formatNumber(percentage)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </article>

        <article className="dashboard-chart-card dashboard-department-card">
          <div className="dashboard-chart-card-heading">
            <div>
              <h3>Department distribution</h3>
              <p>Employees by department</p>
            </div>
            <span className="dashboard-chart-kicker">
              {formatNumber(departmentData.length)} departments
            </span>
          </div>
          {departmentData.length === 0 ? (
            <div className="dashboard-chart-empty" role="status">
              <span className="dashboard-empty-icon" aria-hidden="true">—</span>
              <span>No department records available</span>
            </div>
          ) : (
            <div
              aria-label="Department distribution bar chart"
              className="dashboard-bar-container"
              role="img"
              style={{
                height: `${Math.max(180, Math.min(departmentData.length * 34 + 36, 260))}px`,
              }}
            >
              <ResponsiveContainer height="100%" width="100%">
                <BarChart
                  data={departmentData}
                  layout="vertical"
                  barCategoryGap="28%"
                  margin={{ bottom: 6, left: 8, right: 32, top: 6 }}
                >
                  <XAxis
                    allowDecimals={false}
                    axisLine={false}
                    tick={{ fill: "#718096", fontSize: 12 }}
                    tickLine={false}
                    type="number"
                  />
                  <YAxis
                    dataKey="name"
                    axisLine={false}
                    tick={{ fill: "#718096", fontSize: 12 }}
                    tickFormatter={(value: string) => truncateLabel(value, 16)}
                    tickLine={false}
                    type="category"
                    width={118}
                  />
                  <Tooltip
                    cursor={{ fill: "#f4f7fb" }}
                    contentStyle={{
                      border: "1px solid #dfe7f0",
                      borderRadius: "8px",
                      boxShadow: "0 8px 24px rgba(25,50,80,.10)",
                      fontSize: "12px",
                    }}
                    formatter={(value) => [formatNumber(Number(value)), "Employees"]}
                    labelFormatter={(label) => String(label)}
                  />
                  <Bar
                    dataKey="employeeCount"
                    fill="#4a78a9"
                    name="Employees"
                    radius={[0, 5, 5, 0]}
                    barSize={14}
                  >
                    <LabelList
                      dataKey="employeeCount"
                      fill="#273b55"
                      fontSize={12}
                      fontWeight={700}
                      position="right"
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        <article className="dashboard-chart-card dashboard-attendance-card">
          <div className="dashboard-chart-card-heading">
            <div>
              <h3>Today&apos;s attendance</h3>
              <p>Recorded employee attendance</p>
            </div>
            {hasAttendanceData && (
              <span className="dashboard-attendance-badge">
                {formatNumber(attendanceRate)}% present
              </span>
            )}
          </div>
          {!hasAttendanceData ? (
            <div className="dashboard-chart-empty" role="status">
              <span className="dashboard-empty-icon" aria-hidden="true">—</span>
              <span>No attendance records yet today</span>
            </div>
          ) : (
            <div className="dashboard-attendance-overview">
              <div className="dashboard-attendance-rate">
                <div
                  className="dashboard-attendance-ring"
                  style={{
                    background: `conic-gradient(#2f8f70 ${attendanceRate * 3.6}deg, #edf2f7 0deg)`,
                  }}
                  role="img"
                  aria-label={`${attendanceRate}% attendance rate`}
                >
                  <div>
                    <strong>{formatNumber(attendanceRate)}%</strong>
                    <span>Attendance rate</span>
                  </div>
                </div>
              </div>

              <div className="dashboard-attendance-metrics">
                <div className="dashboard-attendance-metric">
                  <span className="dashboard-attendance-indicator dashboard-present-indicator" />
                  <div>
                    <span>Present</span>
                    <strong>{formatNumber(summary.presentToday)}</strong>
                  </div>
                </div>
                <div className="dashboard-attendance-metric">
                  <span className="dashboard-attendance-indicator dashboard-absent-indicator" />
                  <div>
                    <span>Absent</span>
                    <strong>{formatNumber(summary.absentToday)}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}
        </article>
      </div>
    </section>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  // const { displayName } = useOutletContext<DashboardOutletContext>();
  // const roleLabel = user ? roleLabels[user.role] : "Team member";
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
      {/* <section className="dashboard-welcome-card">
        <div>
          <span className="dashboard-eyebrow">YOUR OVERVIEW</span>
          <h2>Welcome back, {displayName}</h2>
          <p>
            Your Termgrid workspace is ready. Use the navigation to access the
            areas available to your role.
          </p>
        </div>
        <span className="dashboard-role-badge">{roleLabel}</span>
      </section> */}
      <section className="dashboard-page-heading">
    <span className="dashboard-eyebrow">
      {user?.role === "EMPLOYEE" ? "MY WORKSPACE" : "WORKFORCE MANAGEMENT"}
    </span>

    <h2>
      {user?.role === "EMPLOYEE"
        ? "Your workspace"
        : "Workforce overview"}
    </h2>

    <p>
      {user?.role === "EMPLOYEE"
        ? "A quick overview of your attendance and onboarding progress."
        : "Monitor employee activity, workforce distribution and attendance."}
    </p>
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

      {!isLoading &&
        !error &&
        visibleDashboard &&
        (visibleDashboard.role === "ADMIN" ||
          visibleDashboard.role === "HR") && (
          <ManagementCharts summary={visibleDashboard.summary} />
        )}
    </div>
  );
}

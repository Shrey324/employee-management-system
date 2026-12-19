import axios from "axios";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";
import "./Onboarding.css";

type OnboardingStatus = "IN_PROGRESS" | "COMPLETED" | "PENDING" | "WAIVED";

interface OnboardingRecord {
  id: string;
  status: OnboardingStatus;
  startedAt: string;
  completedAt: string | null;
  employee: {
    employeeNumber: string;
    firstName: string;
    lastName: string;
    department: {
      name: string;
    } | null;
  };
  template: {
    name: string;
  };
}

interface OnboardingPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface OnboardingListResponse {
  data: OnboardingRecord[];
  pagination: OnboardingPagination;
}

interface ApiErrorResponse {
  error?: unknown;
}

interface OnboardingListParams {
  page: number;
  limit: number;
  search?: string;
  status?: OnboardingStatus;
}

const pageSize = 20;

const statusOptions: Array<{ value: OnboardingStatus; label: string }> = [
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "PENDING", label: "Pending" },
  { value: "WAIVED", label: "Waived" },
];

function isOnboardingStatus(value: string): value is OnboardingStatus {
  return statusOptions.some((option) => option.value === value);
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }

  return "We couldn't load onboarding records. Check your connection and try again.";
}

function formatStatus(status: OnboardingStatus): string {
  return statusOptions.find((option) => option.value === status)?.label ?? status;
}

function formatStartDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

export default function Onboarding() {
  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [pagination, setPagination] = useState<OnboardingPagination | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<OnboardingStatus | "">("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const hasFilters = Boolean(search.trim() || status);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    const timeoutId = window.setTimeout(() => {
      const params: OnboardingListParams = { page, limit: pageSize };
      const normalizedSearch = search.trim();
      if (normalizedSearch) params.search = normalizedSearch;
      if (status) params.status = status;

      void api
        .get<OnboardingListResponse>("/onboarding", { params })
        .then(({ data }) => {
          if (active) {
            setRecords(data.data);
            setPagination(data.pagination);
          }
        })
        .catch((requestError: unknown) => {
          if (active) {
            setRecords([]);
            setPagination(null);
            setError(getErrorMessage(requestError));
          }
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [page, search, status, retryCount]);

  function handleSearchChange(value: string): void {
    setSearch(value);
    setPage(1);
  }

  function handleStatusChange(value: string): void {
    setStatus(isOnboardingStatus(value) ? value : "");
    setPage(1);
  }

  return (
    <section className="onboarding-page">
      <header className="onboarding-page-heading">
        <div>
          <span className="onboarding-eyebrow">PEOPLE OPERATIONS</span>
          <h2>Onboarding Directory</h2>
          <p>Review onboarding checklists and their current status.</p>
        </div>
        <div aria-label="Total onboarding records" className="onboarding-count-card">
          <span>Total records</span>
          <strong>{pagination?.total.toLocaleString() ?? "—"}</strong>
        </div>
      </header>

      <section aria-label="Onboarding directory" className="onboarding-directory-card">
        <div className="onboarding-toolbar">
          <label className="onboarding-search" htmlFor="onboarding-search">
            <svg aria-hidden="true" fill="none" viewBox="0 0 20 20">
              <circle
                cx="8.8"
                cy="8.8"
                r="5.8"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <path
                d="m13.2 13.2 4 4"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.5"
              />
            </svg>
            <input
              autoComplete="off"
              id="onboarding-search"
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Search employee name or number"
              type="search"
              value={search}
            />
          </label>

          <label className="onboarding-status-filter" htmlFor="onboarding-status">
            <span>Status</span>
            <select
              id="onboarding-status"
              onChange={(event) => handleStatusChange(event.target.value)}
              value={status}
            >
              <option value="">All statuses</option>
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="onboarding-table-container">
          <table className="onboarding-table">
            <thead>
              <tr>
                <th scope="col">Employee ID</th>
                <th scope="col">Employee Name</th>
                <th scope="col">Department</th>
                <th scope="col">Onboarding Template</th>
                <th scope="col">Start Date</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td className="onboarding-table-message" colSpan={7}>
                    <span aria-live="polite" className="onboarding-loading">
                      <span aria-hidden="true" className="onboarding-spinner" />
                      Loading onboarding records...
                    </span>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td className="onboarding-table-message" colSpan={7}>
                    <div className="onboarding-error" role="alert">
                      <p>{error}</p>
                      <button
                        className="onboarding-retry-button"
                        onClick={() => setRetryCount((count) => count + 1)}
                        type="button"
                      >
                        Retry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td className="onboarding-table-message" colSpan={7}>
                    <div className="onboarding-empty-state">
                      <strong>
                        {hasFilters
                          ? "No matching onboarding records"
                          : "No onboarding records yet"}
                      </strong>
                      <span>
                        {hasFilters
                          ? "Try changing your search or status filter."
                          : "There are no onboarding records to display."}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr key={record.id}>
                    <td className="onboarding-employee-number" data-label="Employee ID">
                      {record.employee.employeeNumber}
                    </td>
                    <td className="onboarding-employee-name" data-label="Employee Name">
                      {record.employee.firstName} {record.employee.lastName}
                    </td>
                    <td data-label="Department">{record.employee.department?.name ?? "—"}</td>
                    <td data-label="Onboarding Template">{record.template.name}</td>
                    <td data-label="Start Date">{formatStartDate(record.startedAt)}</td>
                    <td data-label="Status">
                      <span
                        className={`onboarding-status-badge onboarding-status-${record.status
                          .toLowerCase()
                          .replace("_", "-")}`}
                      >
                        {formatStatus(record.status)}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <Link
                        aria-label={`View onboarding details for ${record.employee.firstName} ${record.employee.lastName}`}
                        className="onboarding-view-link"
                        to={`/onboarding/${encodeURIComponent(record.id)}`}
                      >
                        View Details
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && !error && records.length > 0 && pagination && (
          <footer className="onboarding-pagination">
            <span>
              {pagination.total.toLocaleString()} total records · Page {pagination.page} of{" "}
              {pagination.totalPages}
            </span>
            <div className="onboarding-pagination-controls">
              <button
                aria-label="Previous onboarding page"
                disabled={pagination.page <= 1}
                onClick={() => setPage((currentPage) => Math.max(1, currentPage - 1))}
                type="button"
              >
                Previous
              </button>
              <button
                aria-label="Next onboarding page"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() =>
                  setPage((currentPage) =>
                    Math.min(pagination.totalPages, currentPage + 1),
                  )
                }
                type="button"
              >
                Next
              </button>
            </div>
          </footer>
        )}
      </section>
    </section>
  );
}

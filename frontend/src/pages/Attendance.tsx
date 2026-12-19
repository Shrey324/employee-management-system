import axios from "axios";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";
import "./Attendance.css";

type AttendanceStatus = "PRESENT" | "ABSENT" | "HALF_DAY" | "ON_LEAVE";

interface AttendanceEmployee {
  employeeNumber: string;
  firstName: string;
  lastName: string;
  designation: string;
  department: {
    name: string;
  } | null;
}

interface AttendanceRecord {
  id: string;
  employeeId: string;
  policyId: string | null;
  workDate: string;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number | null;
  isLate: boolean;
  status: AttendanceStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  employee: AttendanceEmployee;
}

interface AttendancePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface AttendanceListResponse {
  data: AttendanceRecord[];
  pagination: AttendancePagination;
}

interface ApiErrorResponse {
  error?: unknown;
}

interface AttendanceListParams {
  page: number;
  limit: number;
  workDate?: string;
  fromDate?: string;
  toDate?: string;
  status?: AttendanceStatus;
}

const pageSize = 20;

const statusOptions: Array<{ value: AttendanceStatus; label: string }> = [
  { value: "PRESENT", label: "Present" },
  { value: "ABSENT", label: "Absent" },
  { value: "HALF_DAY", label: "Half Day" },
  { value: "ON_LEAVE", label: "On Leave" },
];

function isAttendanceStatus(value: string): value is AttendanceStatus {
  return statusOptions.some((option) => option.value === value);
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }

  return "We couldn't load attendance records. Check your connection and try again.";
}

function formatStatus(status: AttendanceStatus): string {
  return statusOptions.find((option) => option.value === status)?.label ?? status;
}

function formatWorkDate(value: string): string {
  const datePart = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return "—";

  const [year, month, day] = datePart.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(year, month - 1, day));
}

function formatTimestamp(value: string | null): string {
  if (!value) return "—";
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(timestamp);
}

function formatWorkedTime(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) return "—";

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours === 0) return `${remainingMinutes} min`;
  if (remainingMinutes === 0) return `${hours} hr`;
  return `${hours} hr ${remainingMinutes} min`;
}

export default function Attendance() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [pagination, setPagination] = useState<AttendancePagination | null>(null);
  const [page, setPage] = useState(1);
  const [workDate, setWorkDate] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [status, setStatus] = useState<AttendanceStatus | "">("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const isDateRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);
  const hasFilters = Boolean(workDate || fromDate || toDate || status);

  useEffect(() => {
    if (isDateRangeInvalid) {
      setRecords([]);
      setPagination(null);
      setError(null);
      setIsLoading(false);
      return;
    }

    let active = true;
    setIsLoading(true);
    setError(null);

    const params: AttendanceListParams = { page, limit: pageSize };
    if (workDate) params.workDate = workDate;
    if (fromDate) params.fromDate = fromDate;
    if (toDate) params.toDate = toDate;
    if (status) params.status = status;

    void api
      .get<AttendanceListResponse>("/attendance", { params })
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

    return () => {
      active = false;
    };
  }, [page, workDate, fromDate, toDate, status, retryCount, isDateRangeInvalid]);

  function handleWorkDateChange(value: string): void {
    setWorkDate(value);
    if (value) {
      setFromDate("");
      setToDate("");
    }
    setPage(1);
  }

  function handleFromDateChange(value: string): void {
    setFromDate(value);
    if (value) setWorkDate("");
    setPage(1);
  }

  function handleToDateChange(value: string): void {
    setToDate(value);
    if (value) setWorkDate("");
    setPage(1);
  }

  function clearFilters(): void {
    setWorkDate("");
    setFromDate("");
    setToDate("");
    setStatus("");
    setPage(1);
  }

  return (
    <section className="attendance-page">
      <header className="attendance-page-heading">
        <div>
          <span className="attendance-eyebrow">PEOPLE OPERATIONS</span>
          <h2>Attendance Management</h2>
          <p>Review employee attendance records, hours, and status.</p>
        </div>
        <div aria-label="Total attendance records" className="attendance-count-card">
          <span>Total records</span>
          <strong>{pagination?.total ?? "—"}</strong>
        </div>
      </header>

      <section aria-label="Attendance directory" className="attendance-directory-card">
        <div className="attendance-filters">
          <label className="attendance-filter-field" htmlFor="attendance-work-date">
            <span>Work date</span>
            <input
              id="attendance-work-date"
              onChange={(event) => handleWorkDateChange(event.target.value)}
              type="date"
              value={workDate}
            />
          </label>

          <label className="attendance-filter-field" htmlFor="attendance-from-date">
            <span>From date</span>
            <input
              id="attendance-from-date"
              max={toDate || undefined}
              onChange={(event) => handleFromDateChange(event.target.value)}
              type="date"
              value={fromDate}
            />
          </label>

          <label className="attendance-filter-field" htmlFor="attendance-to-date">
            <span>To date</span>
            <input
              id="attendance-to-date"
              min={fromDate || undefined}
              onChange={(event) => handleToDateChange(event.target.value)}
              type="date"
              value={toDate}
            />
          </label>

          <label className="attendance-filter-field" htmlFor="attendance-status">
            <span>Status</span>
            <select
              id="attendance-status"
              onChange={(event) => {
                const value = event.target.value;
                setStatus(isAttendanceStatus(value) ? value : "");
                setPage(1);
              }}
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

          <button
            className="attendance-clear-filters"
            disabled={!hasFilters}
            onClick={clearFilters}
            type="button"
          >
            Clear filters
          </button>
        </div>

        {isDateRangeInvalid && (
          <p className="attendance-filter-error" role="alert">
            To date must be the same as or later than from date.
          </p>
        )}

        <div className="attendance-table-container">
          <table className="attendance-table">
            <thead>
              <tr>
                <th scope="col">Employee Number</th>
                <th scope="col">Employee Name</th>
                <th scope="col">Designation</th>
                <th scope="col">Department</th>
                <th scope="col">Work Date</th>
                <th scope="col">Check-in</th>
                <th scope="col">Check-out</th>
                <th scope="col">Worked Hours</th>
                <th scope="col">Attendance Status</th>
                <th scope="col">Late</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isDateRangeInvalid ? (
                <tr>
                  <td className="attendance-table-message" colSpan={11}>
                    <div className="attendance-empty-state">
                      <strong>Check the selected date range</strong>
                      <span>Adjust the dates to view attendance records.</span>
                    </div>
                  </td>
                </tr>
              ) : isLoading ? (
                <tr>
                  <td className="attendance-table-message" colSpan={11}>
                    <span aria-live="polite" className="attendance-loading">
                      <span aria-hidden="true" className="attendance-spinner" />
                      Loading attendance records...
                    </span>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td className="attendance-table-message" colSpan={11}>
                    <div className="attendance-error" role="alert">
                      <p>{error}</p>
                      <button
                        className="attendance-retry-button"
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
                  <td className="attendance-table-message" colSpan={11}>
                    <div className="attendance-empty-state">
                      <strong>
                        {hasFilters ? "No matching attendance records" : "No attendance records yet"}
                      </strong>
                      <span>
                        {hasFilters
                          ? "Try changing or clearing the selected filters."
                          : "There are no attendance records to display."}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr key={record.id}>
                    <td className="attendance-employee-number" data-label="Employee Number">
                      {record.employee.employeeNumber}
                    </td>
                    <td className="attendance-employee-name" data-label="Employee Name">
                      {record.employee.firstName} {record.employee.lastName}
                    </td>
                    <td data-label="Designation">{record.employee.designation}</td>
                    <td data-label="Department">{record.employee.department?.name ?? "Unassigned"}</td>
                    <td data-label="Work Date">{formatWorkDate(record.workDate)}</td>
                    <td data-label="Check-in">{formatTimestamp(record.checkIn)}</td>
                    <td data-label="Check-out">{formatTimestamp(record.checkOut)}</td>
                    <td data-label="Worked Hours">{formatWorkedTime(record.workedMinutes)}</td>
                    <td data-label="Attendance Status">
                      <span
                        className={`attendance-status-badge attendance-status-${record.status
                          .toLowerCase()
                          .replace("_", "-")}`}
                      >
                        {formatStatus(record.status)}
                      </span>
                    </td>
                    <td data-label="Late">
                      <span className={`attendance-late-indicator${record.isLate ? " is-late" : ""}`}>
                        {record.isLate ? "Late" : "No"}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <Link
                        aria-label={`View attendance for ${record.employee.firstName} ${record.employee.lastName} on ${formatWorkDate(record.workDate)}`}
                        className="attendance-view-link"
                        to={`/attendance/${encodeURIComponent(record.id)}`}
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && !error && !isDateRangeInvalid && pagination && (
          <footer className="attendance-pagination">
            <span>
              {pagination.total} total records · Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="attendance-pagination-controls">
              <button
                aria-label="Previous attendance page"
                disabled={page <= 1}
                onClick={() => setPage((currentPage) => Math.max(1, currentPage - 1))}
                type="button"
              >
                Previous
              </button>
              <button
                aria-label="Next attendance page"
                disabled={page >= pagination.totalPages}
                onClick={() =>
                  setPage((currentPage) => Math.min(pagination.totalPages, currentPage + 1))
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

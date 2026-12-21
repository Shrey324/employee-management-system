import axios from "axios";
import { useEffect, useRef, useState } from "react";
import api from "../api/axios";
import "./MyAttendance.css";

type AttendanceStatus = "PRESENT" | "ABSENT" | "HALF_DAY" | "ON_LEAVE";

interface AttendanceRecord {
  id: string;
  workDate: string;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number | null;
  isLate: boolean;
  status: AttendanceStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AttendancePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface MyAttendanceResponse {
  data: AttendanceRecord[];
  pagination: AttendancePagination;
}

interface AttendanceActionResponse {
  data: AttendanceRecord;
}

interface ApiErrorResponse {
  error?: unknown;
}

interface MyAttendanceParams {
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
  { value: "HALF_DAY", label: "Half day" },
  { value: "ON_LEAVE", label: "On leave" },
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
  return "We couldn't load your attendance. Check your connection and try again.";
}

function getActionErrorMessage(error: unknown, action: "check-in" | "check-out"): string {
  const actionLabel = action === "check-in" ? "check in" : "check out";
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const responseData = error.response?.data;
    const backendError = responseData?.error;
    const backendCode =
      typeof responseData === "object" &&
      responseData !== null &&
      "code" in responseData &&
      typeof responseData.code === "string"
        ? responseData.code
        : null;

    if (backendCode === "DUPLICATE_ATTENDANCE") {
      return "Your attendance is already recorded for today. Your attendance details have been refreshed.";
    }
    if (backendCode === "CHECK_IN_REQUIRED") {
      return "You need to check in before checking out.";
    }
    if (backendCode === "ALREADY_CHECKED_OUT") {
      return "You have already checked out for today.";
    }
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
    if (error.response?.status === 409) {
      return `This ${actionLabel} may already be recorded. Your attendance is being refreshed.`;
    }
  }
  return `We couldn't ${actionLabel}. Check your connection and try again.`;
}

function formatStatus(status: AttendanceStatus): string {
  return statusOptions.find((option) => option.value === status)?.label ?? status;
}

function getKolkataCalendarDate(date: Date): string {
  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = dateParts.find((part) => part.type === "year")?.value;
  const month = dateParts.find((part) => part.type === "month")?.value;
  const day = dateParts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Unable to determine today's date in Asia/Kolkata");
  }
  return `${year}-${month}-${day}`;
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

export default function MyAttendance() {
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
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord | null>(null);
  const [isTodayLoading, setIsTodayLoading] = useState(true);
  const [todayError, setTodayError] = useState<string | null>(null);
  const [todayRetryCount, setTodayRetryCount] = useState(0);
  const [activeAttendanceAction, setActiveAttendanceAction] = useState<
    "check-in" | "check-out" | null
  >(null);
  const [attendanceActionError, setAttendanceActionError] = useState<string | null>(null);
  const attendanceActionInFlight = useRef(false);

  const isDateRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);
  const hasFilters = Boolean(workDate || fromDate || toDate || status);

  useEffect(() => {
    let active = true;
    const today = getKolkataCalendarDate(new Date());

    setIsTodayLoading(true);
    setTodayError(null);
    void api
      .get<MyAttendanceResponse>("/attendance/me", {
        params: { page: 1, limit: 100, workDate: today },
      })
      .then(({ data }) => {
        if (active) {
          setTodayAttendance(
            data.data.find((record) => record.workDate.slice(0, 10) === today) ?? null,
          );
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setTodayError(getErrorMessage(requestError));
        }
      })
      .finally(() => {
        if (active) setIsTodayLoading(false);
      });

    return () => {
      active = false;
    };
  }, [todayRetryCount]);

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

    const params: MyAttendanceParams = { page, limit: pageSize };
    if (workDate) params.workDate = workDate;
    if (fromDate) params.fromDate = fromDate;
    if (toDate) params.toDate = toDate;
    if (status) params.status = status;

    void api
      .get<MyAttendanceResponse>("/attendance/me", { params })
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

  async function handleAttendanceAction(action: "check-in" | "check-out"): Promise<void> {
    if (attendanceActionInFlight.current) return;

    attendanceActionInFlight.current = true;
    setActiveAttendanceAction(action);
    setAttendanceActionError(null);
    try {
      const { data } = await api.post<AttendanceActionResponse>(
        `/attendance/${action}`,
        {},
      );
      setTodayAttendance(data.data);
      setTodayError(null);
      setTodayRetryCount((count) => count + 1);
      setRetryCount((count) => count + 1);
    } catch (requestError: unknown) {
      setAttendanceActionError(getActionErrorMessage(requestError, action));
      if (axios.isAxiosError(requestError) && requestError.response?.status === 409) {
        setTodayRetryCount((count) => count + 1);
        setRetryCount((count) => count + 1);
      }
    } finally {
      attendanceActionInFlight.current = false;
      setActiveAttendanceAction(null);
    }
  }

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
    <section className="my-attendance-page">
      <header className="my-attendance-heading">
        <div>
          <span className="my-attendance-eyebrow">EMPLOYEE SELF-SERVICE</span>
          <h2>My Attendance</h2>
          <p>Review your attendance dates, recorded hours, and status.</p>
        </div>
        <div aria-label="Total attendance records" className="my-attendance-count-card">
          <span>Total records</span>
          <strong>{pagination?.total.toLocaleString() ?? "—"}</strong>
        </div>
      </header>

      <section aria-labelledby="my-attendance-today-title" className="my-attendance-today-card">
        <div className="my-attendance-today-header">
          <div>
            <span className="my-attendance-today-eyebrow">TODAY · ASIA/KOLKATA</span>
            <h3 id="my-attendance-today-title">Today's Attendance</h3>
          </div>
          {todayAttendance && !todayError && (
            <span
              className={`my-attendance-status my-attendance-status-${todayAttendance.status
                .toLowerCase()
                .replace("_", "-")}`}
            >
              {formatStatus(todayAttendance.status)}
            </span>
          )}
        </div>

        {isTodayLoading ? (
          <div aria-live="polite" className="my-attendance-today-state">
            <span aria-hidden="true" className="my-attendance-spinner" />
            Loading today's attendance...
          </div>
        ) : todayError ? (
          <div className="my-attendance-today-error" role="alert">
            <p>{todayError}</p>
            <button
              className="my-attendance-retry-button"
              onClick={() => setTodayRetryCount((count) => count + 1)}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <div aria-live="polite" className="my-attendance-today-content">
              {!todayAttendance ? (
                <div className="my-attendance-today-status">
                  <strong>Not checked in</strong>
                  <span>Check in to record your attendance for today.</span>
                </div>
              ) : todayAttendance.checkIn !== null && todayAttendance.checkOut === null ? (
                <div className="my-attendance-today-status">
                  <strong>Checked in</strong>
                  <span>Check-in: {formatTimestamp(todayAttendance.checkIn)}</span>
                </div>
              ) : todayAttendance.checkIn !== null && todayAttendance.checkOut !== null ? (
                <div className="my-attendance-today-status">
                  <strong>Attendance completed</strong>
                  <div className="my-attendance-today-times">
                    <span>Check-in: {formatTimestamp(todayAttendance.checkIn)}</span>
                    <span>Check-out: {formatTimestamp(todayAttendance.checkOut)}</span>
                    <span>Worked: {formatWorkedTime(todayAttendance.workedMinutes)}</span>
                  </div>
                </div>
              ) : (
                <div className="my-attendance-today-status">
                  <strong>No check-in time recorded</strong>
                  <span>An attendance record exists for today without a check-in timestamp.</span>
                </div>
              )}
            </div>

            {attendanceActionError && (
              <p className="my-attendance-action-error" role="alert">
                {attendanceActionError}
              </p>
            )}

            <div className="my-attendance-today-actions">
              {!todayAttendance ? (
                <button
                  aria-label="Check in for today's attendance"
                  className="my-attendance-action-button"
                  disabled={activeAttendanceAction !== null}
                  onClick={() => void handleAttendanceAction("check-in")}
                  type="button"
                >
                  {activeAttendanceAction === "check-in" ? "Checking in..." : "Check In"}
                </button>
              ) : todayAttendance.checkIn !== null && todayAttendance.checkOut === null ? (
                <button
                  aria-label="Check out for today's attendance"
                  className="my-attendance-action-button"
                  disabled={activeAttendanceAction !== null}
                  onClick={() => void handleAttendanceAction("check-out")}
                  type="button"
                >
                  {activeAttendanceAction === "check-out" ? "Checking out..." : "Check Out"}
                </button>
              ) : null}
            </div>
          </>
        )}
      </section>

      <section aria-label="My attendance records" className="my-attendance-card">
        <div className="my-attendance-filters">
          <label className="my-attendance-filter-field" htmlFor="my-attendance-work-date">
            <span>Work date</span>
            <input
              id="my-attendance-work-date"
              onChange={(event) => handleWorkDateChange(event.target.value)}
              type="date"
              value={workDate}
            />
          </label>

          <label className="my-attendance-filter-field" htmlFor="my-attendance-from-date">
            <span>From date</span>
            <input
              id="my-attendance-from-date"
              max={toDate || undefined}
              onChange={(event) => handleFromDateChange(event.target.value)}
              type="date"
              value={fromDate}
            />
          </label>

          <label className="my-attendance-filter-field" htmlFor="my-attendance-to-date">
            <span>To date</span>
            <input
              id="my-attendance-to-date"
              min={fromDate || undefined}
              onChange={(event) => handleToDateChange(event.target.value)}
              type="date"
              value={toDate}
            />
          </label>

          <label className="my-attendance-filter-field" htmlFor="my-attendance-status">
            <span>Status</span>
            <select
              id="my-attendance-status"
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
            className="my-attendance-clear-filters"
            disabled={!hasFilters}
            onClick={clearFilters}
            type="button"
          >
            Clear filters
          </button>
        </div>

        {isDateRangeInvalid && (
          <p className="my-attendance-filter-error" role="alert">
            To date must be the same as or later than from date.
          </p>
        )}

        <div className="my-attendance-table-container">
          <table className="my-attendance-table">
            <thead>
              <tr>
                <th scope="col">Work Date</th>
                <th scope="col">Check-in</th>
                <th scope="col">Check-out</th>
                <th scope="col">Worked Hours</th>
                <th scope="col">Status</th>
                <th scope="col">Late</th>
                <th scope="col">Note</th>
              </tr>
            </thead>
            <tbody>
              {isDateRangeInvalid ? (
                <tr>
                  <td className="my-attendance-table-message" colSpan={7}>
                    <div className="my-attendance-empty-state">
                      <strong>Check the selected date range</strong>
                      <span>Adjust the dates to view your attendance.</span>
                    </div>
                  </td>
                </tr>
              ) : isLoading ? (
                <tr>
                  <td className="my-attendance-table-message" colSpan={7}>
                    <span aria-live="polite" className="my-attendance-loading">
                      <span aria-hidden="true" className="my-attendance-spinner" />
                      Loading your attendance...
                    </span>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td className="my-attendance-table-message" colSpan={7}>
                    <div className="my-attendance-error" role="alert">
                      <p>{error}</p>
                      <button
                        className="my-attendance-retry-button"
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
                  <td className="my-attendance-table-message" colSpan={7}>
                    <div className="my-attendance-empty-state">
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
                    <td className="my-attendance-date" data-label="Work Date">
                      {formatWorkDate(record.workDate)}
                    </td>
                    <td data-label="Check-in">{formatTimestamp(record.checkIn)}</td>
                    <td data-label="Check-out">{formatTimestamp(record.checkOut)}</td>
                    <td data-label="Worked Hours">{formatWorkedTime(record.workedMinutes)}</td>
                    <td data-label="Status">
                      <span
                        className={`my-attendance-status my-attendance-status-${record.status
                          .toLowerCase()
                          .replace("_", "-")}`}
                      >
                        {formatStatus(record.status)}
                      </span>
                    </td>
                    <td data-label="Late">
                      <span className={`my-attendance-late${record.isLate ? " is-late" : ""}`}>
                        {record.isLate ? "Late" : "No"}
                      </span>
                    </td>
                    <td className="my-attendance-note" data-label="Note">
                      {record.note || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && !error && !isDateRangeInvalid && records.length > 0 && pagination && (
          <footer className="my-attendance-pagination">
            <span>
              {pagination.total.toLocaleString()} total records · Page {pagination.page} of{" "}
              {pagination.totalPages}
            </span>
            <div className="my-attendance-pagination-controls">
              <button
                aria-label="Previous attendance page"
                disabled={pagination.page <= 1}
                onClick={() => setPage((currentPage) => Math.max(1, currentPage - 1))}
                type="button"
              >
                Previous
              </button>
              <button
                aria-label="Next attendance page"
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

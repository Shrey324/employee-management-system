import axios from "axios";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../api/axios";
import "./AttendanceDetails.css";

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
  employee: {
    employeeNumber: string;
    firstName: string;
    lastName: string;
    designation: string;
    department: {
      name: string;
    } | null;
  };
}

interface AttendanceResponse {
  data: AttendanceRecord;
}

interface ApiErrorResponse {
  error?: unknown;
}

const statusLabels: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  ABSENT: "Absent",
  HALF_DAY: "Half day",
  ON_LEAVE: "On leave",
};

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }

  return "We couldn't load this attendance record. Check your connection and try again.";
}

function formatWorkDate(value: string): string {
  const datePart = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return "—";

  const [year, month, day] = datePart.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(year, month - 1, day));
}

function formatTimestamp(value: string | null, timeOnly = false): string {
  if (!value) return "—";
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) return "—";

  return new Intl.DateTimeFormat(
    undefined,
    timeOnly
      ? { timeStyle: "short" }
      : { dateStyle: "medium", timeStyle: "short" },
  ).format(timestamp);
}

function formatWorkedTime(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) return "—";

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours === 0) return `${remainingMinutes} min`;
  if (remainingMinutes === 0) return `${hours} hr`;
  return `${hours} hr ${remainingMinutes} min`;
}

export default function AttendanceDetails() {
  const { id } = useParams();
  const [attendance, setAttendance] = useState<AttendanceRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!id) {
      setAttendance(null);
      setIsNotFound(true);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    let active = true;
    setIsLoading(true);
    setAttendance(null);
    setLoadError(null);
    setIsNotFound(false);

    void api
      .get<AttendanceResponse>(`/attendance/${encodeURIComponent(id)}`)
      .then(({ data }) => {
        if (active) setAttendance(data.data);
      })
      .catch((requestError: unknown) => {
        if (!active) return;

        if (
          axios.isAxiosError(requestError) &&
          requestError.response?.status === 404
        ) {
          setIsNotFound(true);
          return;
        }

        setLoadError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, retryCount]);

  const backLink = (
    <Link className="attendance-details-back" to="/attendance">
      <span aria-hidden="true">←</span> Back to Attendance
    </Link>
  );

  if (isLoading) {
    return (
      <section className="attendance-details-page">
        {backLink}
        <div aria-live="polite" className="attendance-details-state">
          <span aria-hidden="true" className="attendance-details-spinner" />
          Loading attendance details...
        </div>
      </section>
    );
  }

  if (isNotFound) {
    return (
      <section className="attendance-details-page">
        {backLink}
        <div className="attendance-details-state">
          <h2>Attendance record not found</h2>
          <p>This record may have been removed or the link may be incorrect.</p>
          <div className="attendance-details-state-actions">
            <button onClick={() => setRetryCount((count) => count + 1)} type="button">
              Retry
            </button>
            <Link to="/attendance">Back to Attendance</Link>
          </div>
        </div>
      </section>
    );
  }

  if (loadError || !attendance) {
    return (
      <section className="attendance-details-page">
        {backLink}
        <div className="attendance-details-state" role="alert">
          <h2>Unable to load attendance</h2>
          <p>{loadError ?? "The attendance details are unavailable."}</p>
          <div className="attendance-details-state-actions">
            <button onClick={() => setRetryCount((count) => count + 1)} type="button">
              Retry
            </button>
            <Link to="/attendance">Back to Attendance</Link>
          </div>
        </div>
      </section>
    );
  }

  const employeeName = `${attendance.employee.firstName} ${attendance.employee.lastName}`;

  return (
    <section className="attendance-details-page">
      {backLink}

      <header className="attendance-details-heading">
        <div>
          <span className="attendance-details-eyebrow">ATTENDANCE RECORD</span>
          <h2>{employeeName}</h2>
          <p>
            {attendance.employee.employeeNumber}
            <span aria-hidden="true">·</span>
            {attendance.employee.designation}
          </p>
        </div>
        <div className="attendance-details-heading-badges">
          <span
            className={`attendance-details-status attendance-details-status-${attendance.status
              .toLowerCase()
              .replace("_", "-")}`}
          >
            {statusLabels[attendance.status]}
          </span>
          <span
            className={`attendance-details-late${attendance.isLate ? " is-late" : ""}`}
          >
            {attendance.isLate ? "Late" : "On time"}
          </span>
        </div>
      </header>

      <section aria-label="Attendance information" className="attendance-details-card">
        <div className="attendance-details-card-heading">
          <div>
            <h3>Attendance information</h3>
            <p>Employee and workday details for this attendance record.</p>
          </div>
        </div>

        <dl className="attendance-details-grid">
          <div>
            <dt>Employee name</dt>
            <dd>{employeeName}</dd>
          </div>
          <div>
            <dt>Employee number</dt>
            <dd>{attendance.employee.employeeNumber}</dd>
          </div>
          <div>
            <dt>Designation</dt>
            <dd>{attendance.employee.designation || "—"}</dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd>{attendance.employee.department?.name ?? "Unassigned"}</dd>
          </div>
          <div>
            <dt>Work date</dt>
            <dd>{formatWorkDate(attendance.workDate)}</dd>
          </div>
          <div>
            <dt>Attendance status</dt>
            <dd>{statusLabels[attendance.status]}</dd>
          </div>
          <div>
            <dt>Check-in time</dt>
            <dd>{formatTimestamp(attendance.checkIn, true)}</dd>
          </div>
          <div>
            <dt>Check-out time</dt>
            <dd>{formatTimestamp(attendance.checkOut, true)}</dd>
          </div>
          <div>
            <dt>Worked duration</dt>
            <dd>{formatWorkedTime(attendance.workedMinutes)}</dd>
          </div>
          <div>
            <dt>Late indicator</dt>
            <dd>{attendance.isLate ? "Late" : "Not late"}</dd>
          </div>
          <div className="attendance-details-wide">
            <dt>Attendance note</dt>
            <dd>{attendance.note || "No note recorded"}</dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>{formatTimestamp(attendance.createdAt)}</dd>
          </div>
          <div>
            <dt>Last updated</dt>
            <dd>{formatTimestamp(attendance.updatedAt)}</dd>
          </div>
        </dl>
      </section>
    </section>
  );
}

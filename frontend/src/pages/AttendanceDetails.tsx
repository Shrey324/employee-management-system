import axios from "axios";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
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
  details?: Array<{
    field?: unknown;
    message?: unknown;
  }>;
}

interface UpdateAttendanceRequest {
  status: AttendanceStatus;
  checkIn: string | null;
  checkOut: string | null;
  reason: string;
}

const statusLabels: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  ABSENT: "Absent",
  HALF_DAY: "Half day",
  ON_LEAVE: "On leave",
};

const statusOptions: AttendanceStatus[] = [
  "PRESENT",
  "ABSENT",
  "HALF_DAY",
  "ON_LEAVE",
];

function isAttendanceStatus(value: string): value is AttendanceStatus {
  return statusOptions.some((status) => status === value);
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }

  return "We couldn't load this attendance record. Check your connection and try again.";
}

function getUpdateErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const statusCode = error.response?.status;
    const backendError = error.response?.data?.error;

    if (statusCode === 401) {
      return "Your session has expired. Sign in again to update attendance.";
    }
    if (statusCode === 403) {
      return "You do not have permission to update this attendance record.";
    }
    if (statusCode === 404) {
      return "This attendance record could not be found.";
    }
    if (statusCode === 400) {
      const validationMessages = error.response?.data?.details
        ?.map((detail) => {
          if (typeof detail.message !== "string") return null;
          return typeof detail.field === "string" && detail.field
            ? `${detail.field}: ${detail.message}`
            : detail.message;
        })
        .filter((message): message is string => message !== null);
      if (validationMessages?.length) return validationMessages.join(" ");
    }

    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }

  return "We couldn't complete the attendance update. Check your connection and try again.";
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

function toDateTimeLocal(value: string | null): string {
  if (!value) return "";
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) return "";

  const localTimestamp = new Date(
    timestamp.getTime() - timestamp.getTimezoneOffset() * 60_000,
  );
  return localTimestamp.toISOString().slice(0, 16);
}

function toIsoDateTimeWithLocalOffset(value: string): string | null {
  if (!value) return null;
  const localDate = new Date(value);
  if (Number.isNaN(localDate.getTime())) return null;

  const offsetMinutes = -localDate.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absoluteOffset = Math.abs(offsetMinutes);
  const offsetHours = String(Math.floor(absoluteOffset / 60)).padStart(2, "0");
  const offsetRemainder = String(absoluteOffset % 60).padStart(2, "0");
  const localDateTime = value.length === 16 ? `${value}:00` : value;

  return `${localDateTime}${sign}${offsetHours}:${offsetRemainder}`;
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
  const { user } = useAuth();
  const [attendance, setAttendance] = useState<AttendanceRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editStatus, setEditStatus] = useState<AttendanceStatus>("PRESENT");
  const [editCheckIn, setEditCheckIn] = useState("");
  const [editCheckOut, setEditCheckOut] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);

  const canEdit = user?.role === "ADMIN" || user?.role === "HR";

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

  function openEditModal(record: AttendanceRecord): void {
    setEditStatus(record.status);
    setEditCheckIn(toDateTimeLocal(record.checkIn));
    setEditCheckOut(toDateTimeLocal(record.checkOut));
    setCorrectionReason("");
    setEditError(null);
    setSuccessMessage(null);
    setIsEditModalOpen(true);
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isSavingRef.current) return;

    if (!id) {
      setEditError("The attendance record ID is unavailable.");
      return;
    }

    if (!correctionReason.trim()) {
      setEditError("Enter a correction reason before saving.");
      return;
    }

    if (editCheckOut && !editCheckIn) {
      setEditError("Check-in is required when check-out is provided.");
      return;
    }

    if (
      editCheckIn &&
      editCheckOut &&
      new Date(editCheckOut).getTime() <= new Date(editCheckIn).getTime()
    ) {
      setEditError("Check-out must be later than check-in.");
      return;
    }

    const checkIn = toIsoDateTimeWithLocalOffset(editCheckIn);
    const checkOut = toIsoDateTimeWithLocalOffset(editCheckOut);
    if ((editCheckIn && !checkIn) || (editCheckOut && !checkOut)) {
      setEditError("Enter valid check-in and check-out date and times.");
      return;
    }

    setEditError(null);
    isSavingRef.current = true;
    setIsSaving(true);

    const payload: UpdateAttendanceRequest = {
      status: editStatus,
      checkIn,
      checkOut,
      reason: correctionReason.trim(),
    };

    try {
      await api.patch<AttendanceResponse>(
        `/attendance/${encodeURIComponent(id)}`,
        payload,
      );
      setIsEditModalOpen(false);
      setSuccessMessage("Attendance updated successfully.");
      setRetryCount((count) => count + 1);
    } catch (requestError: unknown) {
      setEditError(getUpdateErrorMessage(requestError));
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  }

  function clearEditMessages(): void {
    setEditError(null);
  }

  const backLink = (
    <Link className="attendance-details-back" to="/attendance">
      <span aria-hidden="true">←</span> Back to Attendance
    </Link>
  );

  if (isLoading) {
    return (
      <section className="attendance-details-page">
        {backLink}
        {successMessage && (
          <div className="attendance-edit-info" role="status">
            {successMessage}
          </div>
        )}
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
        {successMessage && (
          <div className="attendance-edit-info" role="status">
            {successMessage}
          </div>
        )}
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
      {successMessage && (
        <div className="attendance-edit-info" role="status">
          {successMessage}
        </div>
      )}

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
        <div className="attendance-details-heading-actions">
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
          {canEdit && (
            <button
              className="attendance-details-edit-button"
              onClick={() => openEditModal(attendance)}
              type="button"
            >
              Edit Attendance
            </button>
          )}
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

      {isEditModalOpen && (
        <div className="attendance-edit-backdrop">
          <section
            aria-describedby="attendance-edit-description"
            aria-labelledby="attendance-edit-title"
            aria-modal="true"
            className="attendance-edit-modal"
            role="dialog"
          >
            <header className="attendance-edit-modal-heading">
              <div>
                <span className="attendance-details-eyebrow">ATTENDANCE CORRECTION</span>
                <h2 id="attendance-edit-title">Edit attendance</h2>
                <p id="attendance-edit-description">
                  Update this record and provide a reason for the correction.
                </p>
              </div>
            </header>

            <form
              className="attendance-edit-form"
              noValidate
              onSubmit={handleEditSubmit}
            >
              <label className="attendance-edit-field" htmlFor="attendance-edit-status">
                <span>Status</span>
                <select
                  id="attendance-edit-status"
                  onChange={(event) => {
                    if (isAttendanceStatus(event.target.value)) {
                      setEditStatus(event.target.value);
                      clearEditMessages();
                    }
                  }}
                  value={editStatus}
                >
                  {statusOptions.map((status) => (
                    <option key={status} value={status}>
                      {statusLabels[status]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="attendance-edit-field" htmlFor="attendance-edit-check-in">
                <span>Check-in time</span>
                <input
                  id="attendance-edit-check-in"
                  onChange={(event) => {
                    setEditCheckIn(event.target.value);
                    clearEditMessages();
                  }}
                  step="60"
                  type="datetime-local"
                  value={editCheckIn}
                />
              </label>

              <label className="attendance-edit-field" htmlFor="attendance-edit-check-out">
                <span>Check-out time</span>
                <input
                  id="attendance-edit-check-out"
                  onChange={(event) => {
                    setEditCheckOut(event.target.value);
                    clearEditMessages();
                  }}
                  step="60"
                  type="datetime-local"
                  value={editCheckOut}
                />
              </label>

              <label
                className="attendance-edit-field attendance-edit-field-wide"
                htmlFor="attendance-edit-reason"
              >
                <span>Correction reason</span>
                <textarea
                  id="attendance-edit-reason"
                  maxLength={1000}
                  onChange={(event) => {
                    setCorrectionReason(event.target.value);
                    clearEditMessages();
                  }}
                  required
                  rows={3}
                  value={correctionReason}
                />
                <small>Required, up to 1,000 characters.</small>
              </label>

              {editError && (
                <p className="attendance-edit-error" role="alert">
                  {editError}
                </p>
              )}

              <div className="attendance-edit-actions">
                <button
                  className="attendance-edit-cancel"
                  disabled={isSaving}
                  onClick={() => setIsEditModalOpen(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  aria-busy={isSaving}
                  className="attendance-edit-save"
                  disabled={isSaving}
                  type="submit"
                >
                  {isSaving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

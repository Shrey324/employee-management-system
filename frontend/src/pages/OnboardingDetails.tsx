import axios from "axios";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import "./OnboardingDetails.css";

type ChecklistStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "WAIVED";
type DocumentReviewStatus = "PENDING" | "APPROVED" | "REJECTED";

interface OnboardingPerson {
  id: string;
  email: string;
  employee: {
    firstName: string;
    lastName: string;
  } | null;
}

interface OnboardingTask {
  id: string;
  status: ChecklistStatus;
  dueAt: string | null;
  completedAt: string | null;
  notes: string | null;
  templateTask: {
    title: string;
    code: string;
    description: string | null;
    isRequired: boolean;
    displayOrder: number;
  };
  assignedTo: OnboardingPerson | null;
  completedBy: OnboardingPerson | null;
}

interface OnboardingDetailsRecord {
  id: string;
  status: ChecklistStatus;
  startedAt: string;
  completedAt: string | null;
  employee: {
    id: string;
    employeeNumber: string;
    firstName: string;
    lastName: string;
    workEmail: string;
    designation: string;
    hireDate: string;
    department: {
      id: string;
      name: string;
    } | null;
  };
  template: {
    id: string;
    name: string;
    version: number;
  };
  tasks: OnboardingTask[];
}

interface OnboardingDetailsResponse {
  data: OnboardingDetailsRecord;
}

interface OnboardingDocumentReviewer {
  id: string;
  email: string;
  employee: {
    firstName: string;
    lastName: string;
  } | null;
}

interface OnboardingDocument {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  reviewStatus: DocumentReviewStatus;
  uploadedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  reviewer: OnboardingDocumentReviewer | null;
}

interface OnboardingDocumentsResponse {
  data: OnboardingDocument[];
}

interface OnboardingDocumentResponse {
  data: OnboardingDocument;
}

interface ApiErrorResponse {
  error?: unknown;
  details?: unknown;
}

interface TaskEditValues {
  status: ChecklistStatus;
  notes: string;
}

interface UpdateTaskPayload {
  status?: ChecklistStatus;
  notes?: string | null;
}

interface TaskValidationDetail {
  field?: unknown;
  message?: unknown;
}

const checklistStatusOptions: Array<{ value: ChecklistStatus; label: string }> = [
  { value: "PENDING", label: "Pending" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "WAIVED", label: "Waived" },
];

function isChecklistStatus(value: string): value is ChecklistStatus {
  return checklistStatusOptions.some((option) => option.value === value);
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (!axios.isAxiosError<ApiErrorResponse>(error)) return fallback;

  const status = error.response?.status;
  const responseData = error.response?.data;
  if (status === 401) return "Your session has expired. Sign in again to continue.";
  if (status === 403) return "You do not have permission to update onboarding tasks.";
  if (status === 404) return "The onboarding record or task could not be found.";

  const validationDetails = Array.isArray(responseData?.details)
    ? responseData.details
        .map((detail) => {
          if (
            typeof detail === "object" &&
            detail !== null &&
            "message" in detail &&
            typeof (detail as TaskValidationDetail).message === "string"
          ) {
            return (detail as TaskValidationDetail).message as string;
          }
          return null;
        })
        .filter((message): message is string => message !== null)
    : [];
  const backendError = responseData?.error;

  if (validationDetails.length > 0) {
    return validationDetails.join(" ");
  }
  if (typeof backendError === "string" && backendError.trim()) {
    return backendError;
  }
  return fallback;
}

function formatStatus(status: ChecklistStatus): string {
  return checklistStatusOptions.find((option) => option.value === status)?.label ?? status;
}

function formatDate(value: string | null): string {
  if (!value) return "—";

  const datePart = value.slice(0, 10);
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (dateMatch) {
    const [, year, month, day] = dateMatch;
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(Number(year), Number(month) - 1, Number(day)));
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatFileSize(size: number): string {
  if (!Number.isFinite(size) || size < 0) return "Size unavailable";
  if (size < 1024) return `${size} B`;

  const units = ["KB", "MB", "GB"];
  let value = size / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const unit = units[unitIndex] ?? "GB";
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value)} ${unit}`;
}

function formatDocumentReviewStatus(status: DocumentReviewStatus): string {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function formatDocumentReviewer(reviewer: OnboardingDocumentReviewer | null): string {
  if (!reviewer) return "—";
  const name = reviewer.employee
    ? `${reviewer.employee.firstName} ${reviewer.employee.lastName}`.trim()
    : "";
  return name || reviewer.email || "—";
}

function getDocumentErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const responseData = error.response?.data;
    const backendError =
      typeof responseData === "object" &&
      responseData !== null &&
      "error" in responseData
        ? responseData.error
        : null;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }

    if (error.response?.status === 401) {
      return "Your session has expired. Sign in again to continue.";
    }
    if (error.response?.status === 403) {
      return "You do not have permission to access onboarding documents.";
    }
    if (error.response?.status === 404) {
      return "The onboarding document could not be found.";
    }
  }
  return fallback;
}

function formatPerson(person: OnboardingPerson | null): string {
  if (!person) return "—";
  const name = person.employee
    ? `${person.employee.firstName} ${person.employee.lastName}`.trim()
    : "";
  return name || person.email;
}

function getTaskChanges(
  task: OnboardingTask,
  values: TaskEditValues,
): UpdateTaskPayload {
  const changes: UpdateTaskPayload = {};
  if (values.status !== task.status) {
    changes.status = values.status;
  }

  const updatedNotes = values.notes.trim();
  if (updatedNotes !== (task.notes ?? "")) {
    changes.notes = updatedNotes || null;
  }
  return changes;
}

export default function OnboardingDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const [onboarding, setOnboarding] = useState<OnboardingDetailsRecord | null>(null);
  const [taskEdits, setTaskEdits] = useState<Record<string, TaskEditValues>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [taskErrors, setTaskErrors] = useState<Record<string, string>>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [documents, setDocuments] = useState<OnboardingDocument[]>([]);
  const [areDocumentsLoading, setAreDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState<string | null>(null);
  const [documentsRetryCount, setDocumentsRetryCount] = useState(0);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string | null>(null);
  const [documentActionErrors, setDocumentActionErrors] = useState<
    Record<string, string>
  >({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewingDocumentId, setReviewingDocumentId] = useState<string | null>(null);
  const [documentSuccessMessage, setDocumentSuccessMessage] = useState<string | null>(null);

  const canUpdateTasks = user?.role === "ADMIN" || user?.role === "HR";

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    setIsNotFound(false);

    if (!id) {
      setIsLoading(false);
      setIsNotFound(true);
      return () => {
        active = false;
      };
    }

    void api
      .get<OnboardingDetailsResponse>(`/onboarding/${encodeURIComponent(id)}`)
      .then(({ data }) => {
        if (active) {
          const record = data.data;
          setOnboarding(record);
          setTaskEdits(
            Object.fromEntries(
              record.tasks.map((task) => [
                task.id,
                { status: task.status, notes: task.notes ?? "" },
              ]),
            ),
          );
          setTaskErrors({});
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          if (axios.isAxiosError(requestError) && requestError.response?.status === 404) {
            setIsNotFound(true);
            return;
          }
          setLoadError(
            getErrorMessage(
              requestError,
              "We couldn't load onboarding details. Check your connection and try again.",
            ),
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, retryCount]);

  useEffect(() => {
    let active = true;
    setAreDocumentsLoading(true);
    setDocumentsError(null);

    if (!id) {
      setDocuments([]);
      setDocumentsError("The onboarding record ID is unavailable.");
      setAreDocumentsLoading(false);
      return () => {
        active = false;
      };
    }

    void api
      .get<OnboardingDocumentsResponse>(
        `/onboarding/${encodeURIComponent(id)}/documents`,
      )
      .then(({ data }) => {
        if (active) setDocuments(data.data);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setDocumentsError(
            getDocumentErrorMessage(
              requestError,
              "We couldn't load onboarding documents. Check your connection and try again.",
            ),
          );
        }
      })
      .finally(() => {
        if (active) setAreDocumentsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, documentsRetryCount]);

  function handleTaskEditChange<K extends keyof TaskEditValues>(
    taskId: string,
    field: K,
    value: TaskEditValues[K],
  ): void {
    setTaskEdits((current) => {
      const task = onboarding?.tasks.find((item) => item.id === taskId);
      const existing = current[taskId] ?? {
        status: task?.status ?? "PENDING",
        notes: task?.notes ?? "",
      };
      return {
        ...current,
        [taskId]: {
          ...existing,
          [field]: value,
        },
      };
    });
    setTaskErrors((current) => {
      const next = { ...current };
      delete next[taskId];
      return next;
    });
    setSuccessMessage(null);
  }

  async function saveTaskChanges(taskId: string): Promise<void> {
    if (!canUpdateTasks || savingTaskId) return;

    const task = onboarding?.tasks.find((item) => item.id === taskId);
    const values = taskEdits[taskId];
    if (!task || !values) return;

    const changes = getTaskChanges(task, values);
    if (Object.keys(changes).length === 0) return;

    setSavingTaskId(taskId);
    setTaskErrors((current) => {
      const next = { ...current };
      delete next[taskId];
      return next;
    });
    setSuccessMessage(null);

    try {
      await api.patch(`/onboarding/tasks/${encodeURIComponent(taskId)}`, changes);
      setSuccessMessage("Onboarding task updated successfully.");
      setRetryCount((count) => count + 1);
    } catch (requestError: unknown) {
      setTaskErrors((current) => ({
        ...current,
        [taskId]: getErrorMessage(
          requestError,
          "We couldn't save this task. Check your connection and try again.",
        ),
      }));
    } finally {
      setSavingTaskId(null);
    }
  }

  async function downloadDocument(document: OnboardingDocument): Promise<void> {
    if (downloadingDocumentId) return;

    setDownloadingDocumentId(document.id);
    setDocumentActionErrors((current) => {
      const next = { ...current };
      delete next[document.id];
      return next;
    });

    try {
      const response = await api.get<Blob>(
        `/onboarding/documents/${encodeURIComponent(document.id)}/download`,
        { responseType: "blob" },
      );
      const objectUrl = window.URL.createObjectURL(response.data);
      const link = window.document.createElement("a");
      link.href = objectUrl;
      link.download = document.fileName;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
    } catch (requestError: unknown) {
      setDocumentActionErrors((current) => ({
        ...current,
        [document.id]: getDocumentErrorMessage(
          requestError,
          "We couldn't download this document. Check your connection and try again.",
        ),
      }));
    } finally {
      setDownloadingDocumentId(null);
    }
  }

  async function reviewDocument(
    document: OnboardingDocument,
    status: Exclude<DocumentReviewStatus, "PENDING">,
  ): Promise<void> {
    if (!canUpdateTasks || reviewingDocumentId) return;

    setReviewingDocumentId(document.id);
    setDocumentSuccessMessage(null);
    setDocumentActionErrors((current) => {
      const next = { ...current };
      delete next[document.id];
      return next;
    });

    const reviewNote = reviewNotes[document.id]?.trim();
    const payload = {
      status,
      ...(reviewNote ? { reviewNote } : {}),
    };

    try {
      const response = await api.patch<OnboardingDocumentResponse>(
        `/onboarding/documents/${encodeURIComponent(document.id)}/review`,
        payload,
      );
      setDocuments((current) =>
        current.map((item) =>
          item.id === document.id ? response.data.data : item,
        ),
      );
      setDocumentSuccessMessage(
        `Document ${status === "APPROVED" ? "approved" : "rejected"} successfully.`,
      );
      setDocumentsRetryCount((count) => count + 1);
    } catch (requestError: unknown) {
      setDocumentActionErrors((current) => ({
        ...current,
        [document.id]: getDocumentErrorMessage(
          requestError,
          "We couldn't review this document. Check your connection and try again.",
        ),
      }));
    } finally {
      setReviewingDocumentId(null);
    }
  }

  if (isLoading) {
    return (
      <section aria-live="polite" className="onboarding-details-state">
        <span aria-hidden="true" className="onboarding-details-spinner" />
        Loading onboarding details...
      </section>
    );
  }

  if (isNotFound) {
    return (
      <section className="onboarding-details-state">
        <h2>Onboarding record not found</h2>
        <p>This onboarding record may have been removed or the link may be incorrect.</p>
        <div className="onboarding-details-state-actions">
          <button onClick={() => setRetryCount((count) => count + 1)} type="button">
            Retry
          </button>
          <Link to="/onboarding">Back to Onboarding Directory</Link>
        </div>
      </section>
    );
  }

  if (loadError || !onboarding) {
    return (
      <section className="onboarding-details-state" role="alert">
        <h2>Unable to load onboarding</h2>
        <p>{loadError ?? "The onboarding details are unavailable."}</p>
        <div className="onboarding-details-state-actions">
          <button onClick={() => setRetryCount((count) => count + 1)} type="button">
            Retry
          </button>
          <Link to="/onboarding">Back to Onboarding Directory</Link>
        </div>
      </section>
    );
  }

  const sortedTasks = [...onboarding.tasks].sort(
    (first, second) =>
      first.templateTask.displayOrder - second.templateTask.displayOrder,
  );
  const employeeName = `${onboarding.employee.firstName} ${onboarding.employee.lastName}`;

  return (
    <section className="onboarding-details-page">
      <Link className="onboarding-details-back" to="/onboarding">
        <span aria-hidden="true">←</span> Back to Onboarding Directory
      </Link>

      {successMessage && (
        <div className="onboarding-details-success" role="status">
          <span>{successMessage}</span>
          <button
            aria-label="Dismiss confirmation"
            onClick={() => setSuccessMessage(null)}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      <header className="onboarding-details-heading">
        <div>
          <span className="onboarding-details-eyebrow">ONBOARDING RECORD</span>
          <h2>{employeeName}</h2>
          <p>
            {onboarding.employee.employeeNumber} <span aria-hidden="true">·</span>{" "}
            {onboarding.template.name} v{onboarding.template.version}
          </p>
        </div>
        <span
          className={`onboarding-details-status onboarding-details-status-${onboarding.status
            .toLowerCase()
            .replace("_", "-")}`}
        >
          {formatStatus(onboarding.status)}
        </span>
      </header>

      <div className="onboarding-details-summary">
        <section aria-labelledby="onboarding-employee-title" className="onboarding-details-card">
          <header className="onboarding-details-card-heading">
            <h3 id="onboarding-employee-title">Employee information</h3>
          </header>
          <dl className="onboarding-details-grid">
            <div>
              <dt>Employee number</dt>
              <dd>{onboarding.employee.employeeNumber}</dd>
            </div>
            <div>
              <dt>Employee name</dt>
              <dd>{employeeName}</dd>
            </div>
            <div>
              <dt>Work email</dt>
              <dd>
                <a href={`mailto:${onboarding.employee.workEmail}`}>
                  {onboarding.employee.workEmail}
                </a>
              </dd>
            </div>
            <div>
              <dt>Designation</dt>
              <dd>{onboarding.employee.designation}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{onboarding.employee.department?.name ?? "—"}</dd>
            </div>
            <div>
              <dt>Hire date</dt>
              <dd>{formatDate(onboarding.employee.hireDate)}</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="onboarding-record-title" className="onboarding-details-card">
          <header className="onboarding-details-card-heading">
            <h3 id="onboarding-record-title">Onboarding information</h3>
          </header>
          <dl className="onboarding-details-grid">
            <div>
              <dt>Template</dt>
              <dd>
                {onboarding.template.name} · Version {onboarding.template.version}
              </dd>
            </div>
            <div>
              <dt>Start date</dt>
              <dd>{formatDate(onboarding.startedAt)}</dd>
            </div>
            <div>
              <dt>Overall status</dt>
              <dd>{formatStatus(onboarding.status)}</dd>
            </div>
            {onboarding.completedAt && (
              <div>
                <dt>Completion date</dt>
                <dd>{formatDate(onboarding.completedAt)}</dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      <section
        aria-labelledby="onboarding-documents-title"
        className="onboarding-details-card"
      >
        <header className="onboarding-details-card-heading">
          <h3 id="onboarding-documents-title">Onboarding Documents</h3>
          <p>Review submitted documents and download the original files.</p>
        </header>

        {documentSuccessMessage && (
          <p className="onboarding-document-success" role="status">
            {documentSuccessMessage}
          </p>
        )}

        {areDocumentsLoading ? (
          <div aria-live="polite" className="onboarding-details-empty">
            <span aria-hidden="true" className="onboarding-details-spinner" />
            <span>Loading onboarding documents...</span>
          </div>
        ) : documentsError ? (
          <div className="onboarding-document-load-error" role="alert">
            <p>{documentsError}</p>
            <button
              className="onboarding-document-retry"
              onClick={() => setDocumentsRetryCount((count) => count + 1)}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : documents.length === 0 ? (
          <div className="onboarding-details-empty">
            <strong>No documents submitted</strong>
            <span>Documents uploaded by this employee will appear here.</span>
          </div>
        ) : (
          <div className="onboarding-document-list">
            {documents.map((document) => {
              const isReviewing = reviewingDocumentId === document.id;
              const isDownloading = downloadingDocumentId === document.id;
              const reviewerName = formatDocumentReviewer(document.reviewer);

              return (
                <article className="onboarding-document-card" key={document.id}>
                  <header className="onboarding-document-heading">
                    <div className="onboarding-document-title">
                      <h4>{document.fileName}</h4>
                      <span
                        className={`onboarding-document-status onboarding-document-status-${document.reviewStatus.toLowerCase()}`}
                      >
                        {formatDocumentReviewStatus(document.reviewStatus)}
                      </span>
                    </div>
                    <button
                      className="onboarding-document-download"
                      disabled={downloadingDocumentId !== null}
                      onClick={() => void downloadDocument(document)}
                      type="button"
                    >
                      {isDownloading ? "Downloading..." : "Download"}
                    </button>
                  </header>

                  <dl className="onboarding-document-meta">
                    <div>
                      <dt>File size</dt>
                      <dd>{formatFileSize(document.fileSizeBytes)}</dd>
                    </div>
                    <div>
                      <dt>Uploaded</dt>
                      <dd>{formatDate(document.uploadedAt)}</dd>
                    </div>
                    {document.reviewStatus !== "PENDING" && (
                      <>
                        <div>
                          <dt>Reviewed</dt>
                          <dd>{formatDate(document.reviewedAt)}</dd>
                        </div>
                        <div>
                          <dt>Reviewer</dt>
                          <dd>{reviewerName}</dd>
                        </div>
                      </>
                    )}
                  </dl>

                  {document.reviewNote && (
                    <div
                      className={`onboarding-document-review-note${document.reviewStatus === "REJECTED" ? " onboarding-document-review-note-rejected" : ""}`}
                    >
                      <strong>
                        {document.reviewStatus === "REJECTED"
                          ? "HR feedback — action required"
                          : "HR review note"}
                      </strong>
                      <p>{document.reviewNote}</p>
                    </div>
                  )}

                  {documentActionErrors[document.id] && (
                    <p className="onboarding-document-error" role="alert">
                      {documentActionErrors[document.id]}
                    </p>
                  )}

                  {document.reviewStatus === "PENDING" && canUpdateTasks && (
                    <div className="onboarding-document-review">
                      <label htmlFor={`review-note-${document.id}`}>
                        Review note <span>(optional)</span>
                      </label>
                      <textarea
                        disabled={reviewingDocumentId !== null}
                        id={`review-note-${document.id}`}
                        maxLength={2000}
                        onChange={(event) =>
                          setReviewNotes((current) => ({
                            ...current,
                            [document.id]: event.target.value,
                          }))
                        }
                        placeholder="Add feedback for the employee, if needed"
                        value={reviewNotes[document.id] ?? ""}
                      />
                      <div className="onboarding-document-review-actions">
                        <button
                          className="onboarding-document-approve"
                          disabled={reviewingDocumentId !== null}
                          onClick={() => void reviewDocument(document, "APPROVED")}
                          type="button"
                        >
                          {isReviewing ? "Saving..." : "Approve"}
                        </button>
                        <button
                          className="onboarding-document-reject"
                          disabled={reviewingDocumentId !== null}
                          onClick={() => void reviewDocument(document, "REJECTED")}
                          type="button"
                        >
                          {isReviewing ? "Saving..." : "Reject"}
                        </button>
                      </div>
                    </div>
                  )}
                  {document.reviewStatus === "PENDING" && !canUpdateTasks && (
                    <p className="onboarding-document-pending">
                      Awaiting HR/Admin review.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="onboarding-checklist-title" className="onboarding-details-card">
        <header className="onboarding-details-card-heading">
          <h3 id="onboarding-checklist-title">Onboarding checklist</h3>
          <p>Review task details and update checklist status or notes.</p>
        </header>

        {sortedTasks.length === 0 ? (
          <div className="onboarding-details-empty">
            <strong>No checklist tasks</strong>
            <span>This onboarding template does not have any tasks.</span>
          </div>
        ) : (
          <div className="onboarding-task-list">
            {sortedTasks.map((task) => {
              const editValues = taskEdits[task.id] ?? {
                status: task.status,
                notes: task.notes ?? "",
              };
              const taskChanges = getTaskChanges(task, editValues);
              const hasChanges = Object.keys(taskChanges).length > 0;
              const isSaving = savingTaskId === task.id;

              return (
                <article className="onboarding-task-card" key={task.id}>
                  <header className="onboarding-task-heading">
                    <div>
                      <span className="onboarding-task-code">{task.templateTask.code}</span>
                      <h4>{task.templateTask.title}</h4>
                    </div>
                    <span
                      className={`onboarding-details-status onboarding-details-status-${task.status
                        .toLowerCase()
                        .replace("_", "-")}`}
                    >
                      {formatStatus(task.status)}
                    </span>
                  </header>

                  {task.templateTask.description && (
                    <p className="onboarding-task-description">
                      {task.templateTask.description}
                    </p>
                  )}

                  <dl className="onboarding-task-meta">
                    <div>
                      <dt>Requirement</dt>
                      <dd>{task.templateTask.isRequired ? "Required" : "Optional"}</dd>
                    </div>
                    {task.dueAt && (
                      <div>
                        <dt>Due date</dt>
                        <dd>{formatDate(task.dueAt)}</dd>
                      </div>
                    )}
                    {task.completedAt && (
                      <div>
                        <dt>Completion date</dt>
                        <dd>{formatDate(task.completedAt)}</dd>
                      </div>
                    )}
                    {task.assignedTo && (
                      <div>
                        <dt>Assigned to</dt>
                        <dd>
                          {formatPerson(task.assignedTo)}
                          {task.assignedTo.employee && (
                            <span className="onboarding-task-email">
                              {task.assignedTo.email}
                            </span>
                          )}
                        </dd>
                      </div>
                    )}
                    {task.completedBy && (
                      <div>
                        <dt>Completed by</dt>
                        <dd>
                          {formatPerson(task.completedBy)}
                          <span className="onboarding-task-email">
                            {task.completedBy.email}
                          </span>
                        </dd>
                      </div>
                    )}
                  </dl>

                  {canUpdateTasks ? (
                    <div className="onboarding-task-editor">
                      <label className="onboarding-task-field">
                        <span>Status</span>
                        <select
                          disabled={savingTaskId !== null}
                          onChange={(event) => {
                            const value = event.target.value;
                            if (isChecklistStatus(value)) {
                              handleTaskEditChange(task.id, "status", value);
                            }
                          }}
                          value={editValues.status}
                        >
                          {checklistStatusOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="onboarding-task-field">
                        <span>Notes</span>
                        <textarea
                          disabled={savingTaskId !== null}
                          onChange={(event) =>
                            handleTaskEditChange(task.id, "notes", event.target.value)
                          }
                          rows={3}
                          value={editValues.notes}
                        />
                      </label>
                      {taskErrors[task.id] && (
                        <p className="onboarding-task-error" role="alert">
                          {taskErrors[task.id]}
                        </p>
                      )}
                      <div className="onboarding-task-actions">
                        <button
                          className="onboarding-task-save"
                          disabled={!hasChanges || savingTaskId !== null}
                          onClick={() => void saveTaskChanges(task.id)}
                          type="button"
                        >
                          {isSaving ? "Saving..." : "Save Changes"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="onboarding-task-notes">
                      <strong>Notes</strong>
                      <p>{task.notes || "—"}</p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}

import axios from "axios";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import "./OnboardingDetails.css";

type ChecklistStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "WAIVED";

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

import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import "./MyOnboarding.css";

type ChecklistStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "WAIVED";

interface OnboardingPerson {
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

interface MyOnboardingRecord {
  id: string;
  status: ChecklistStatus;
  startedAt: string;
  completedAt: string | null;
  employee: {
    employeeNumber: string;
    firstName: string;
    lastName: string;
    workEmail: string;
    designation: string;
    hireDate: string;
    status: string;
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

interface MyOnboardingResponse {
  data: MyOnboardingRecord;
}

interface ApiErrorResponse {
  error?: unknown;
}

const checklistStatusOptions: Array<{ value: ChecklistStatus; label: string }> = [
  { value: "PENDING", label: "Pending" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "WAIVED", label: "Waived" },
];

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }
  return "We couldn't load your onboarding information. Check your connection and try again.";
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
  if (!person) return "Not assigned";
  const name = person.employee
    ? `${person.employee.firstName} ${person.employee.lastName}`.trim()
    : "";
  return name || person.email;
}

function isAxiosNotFound(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404;
}

export default function MyOnboarding() {
  const [onboarding, setOnboarding] = useState<MyOnboardingRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    setIsNotFound(false);

    void api
      .get<MyOnboardingResponse>("/onboarding/me")
      .then(({ data }) => {
        if (active) setOnboarding(data.data);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setOnboarding(null);
          if (isAxiosNotFound(requestError)) {
            setIsNotFound(true);
            setLoadError(getErrorMessage(requestError));
          } else {
            setLoadError(getErrorMessage(requestError));
          }
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryCount]);

  const tasks = useMemo(
    () =>
      onboarding
        ? [...onboarding.tasks].sort(
            (first, second) =>
              first.templateTask.displayOrder - second.templateTask.displayOrder,
          )
        : [],
    [onboarding],
  );
  const requiredTasks = tasks.filter((task) => task.templateTask.isRequired);
  const completedRequiredTasks = requiredTasks.filter(
    (task) => task.status === "COMPLETED" || task.status === "WAIVED",
  ).length;
  const progressPercent =
    requiredTasks.length === 0
      ? 100
      : Math.round((completedRequiredTasks / requiredTasks.length) * 100);

  if (isLoading) {
    return (
      <section aria-live="polite" className="my-onboarding-state">
        <span aria-hidden="true" className="my-onboarding-spinner" />
        <p>Loading your onboarding information...</p>
      </section>
    );
  }

  if (isNotFound) {
    return (
      <section className="my-onboarding-state" role="status">
        <span aria-hidden="true" className="my-onboarding-state-icon">
          i
        </span>
        <h2>No onboarding record found</h2>
        <p>{loadError ?? "Your onboarding checklist is not available yet."}</p>
        <button
          className="my-onboarding-primary-button"
          onClick={() => setRetryCount((count) => count + 1)}
          type="button"
        >
          Retry
        </button>
      </section>
    );
  }

  if (loadError || !onboarding) {
    return (
      <section className="my-onboarding-state" role="alert">
        <span aria-hidden="true" className="my-onboarding-state-icon is-error">
          !
        </span>
        <h2>Unable to load onboarding</h2>
        <p>{loadError ?? "Your onboarding information could not be loaded."}</p>
        <button
          className="my-onboarding-primary-button"
          onClick={() => setRetryCount((count) => count + 1)}
          type="button"
        >
          Retry
        </button>
      </section>
    );
  }

  const employeeName =
    `${onboarding.employee.firstName} ${onboarding.employee.lastName}`.trim();

  return (
    <section className="my-onboarding-page">
      <header className="my-onboarding-heading">
        <div>
          <span className="my-onboarding-eyebrow">EMPLOYEE SELF-SERVICE</span>
          <h2>My Onboarding</h2>
          <p>View your onboarding details and checklist.</p>
        </div>
        <span
          className={`my-onboarding-status my-onboarding-status-${onboarding.status
            .toLowerCase()
            .replace("_", "-")}`}
        >
          {formatStatus(onboarding.status)}
        </span>
      </header>

      <section aria-label="Onboarding progress" className="my-onboarding-progress-card">
        <div className="my-onboarding-progress-heading">
          <div>
            <h3>Required task progress</h3>
            <p>
              {requiredTasks.length === 0
                ? "There are no required checklist tasks."
                : `${completedRequiredTasks} of ${requiredTasks.length} required tasks completed or waived`}
            </p>
          </div>
          <strong>{progressPercent}%</strong>
        </div>
        <div
          aria-label={`${progressPercent}% of required onboarding tasks completed or waived`}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={progressPercent}
          className="my-onboarding-progress-track"
          role="progressbar"
        >
          <span style={{ width: `${progressPercent}%` }} />
        </div>
      </section>

      <section aria-labelledby="my-onboarding-overview-title" className="my-onboarding-card">
        <div className="my-onboarding-card-heading">
          <h3 id="my-onboarding-overview-title">Onboarding overview</h3>
          <p>Your employee and onboarding information</p>
        </div>
        <dl className="my-onboarding-overview-grid">
          <div>
            <dt>Employee name</dt>
            <dd>{employeeName || "—"}</dd>
          </div>
          <div>
            <dt>Employee number</dt>
            <dd>{onboarding.employee.employeeNumber}</dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd>{onboarding.employee.department?.name ?? "—"}</dd>
          </div>
          <div>
            <dt>Designation</dt>
            <dd>{onboarding.employee.designation}</dd>
          </div>
          <div>
            <dt>Work email</dt>
            <dd>{onboarding.employee.workEmail}</dd>
          </div>
          <div>
            <dt>Onboarding template</dt>
            <dd>
              {onboarding.template.name} <span>v{onboarding.template.version}</span>
            </dd>
          </div>
          <div>
            <dt>Start date</dt>
            <dd>{formatDate(onboarding.startedAt)}</dd>
          </div>
          {onboarding.completedAt && (
            <div>
              <dt>Completion date</dt>
              <dd>{formatDate(onboarding.completedAt)}</dd>
            </div>
          )}
        </dl>
      </section>

      <section aria-labelledby="my-onboarding-checklist-title" className="my-onboarding-card">
        <div className="my-onboarding-card-heading">
          <div>
            <h3 id="my-onboarding-checklist-title">Onboarding checklist</h3>
            <p>{tasks.length} checklist {tasks.length === 1 ? "task" : "tasks"}</p>
          </div>
        </div>

        {tasks.length === 0 ? (
          <div className="my-onboarding-empty">
            <strong>No checklist tasks</strong>
            <span>Your onboarding record does not have any tasks yet.</span>
          </div>
        ) : (
          <ol className="my-onboarding-task-list">
            {tasks.map((task) => (
              <li className="my-onboarding-task-card" key={task.id}>
                <div className="my-onboarding-task-heading">
                  <div className="my-onboarding-task-title">
                    <span className="my-onboarding-task-code">{task.templateTask.code}</span>
                    <h4>{task.templateTask.title}</h4>
                  </div>
                  <span
                    className={`my-onboarding-status my-onboarding-status-${task.status
                      .toLowerCase()
                      .replace("_", "-")}`}
                  >
                    {formatStatus(task.status)}
                  </span>
                </div>
                <div className="my-onboarding-task-labels">
                  <span
                    className={`my-onboarding-requirement${
                      task.templateTask.isRequired ? " is-required" : ""
                    }`}
                  >
                    {task.templateTask.isRequired ? "Required" : "Optional"}
                  </span>
                </div>
                {task.templateTask.description && (
                  <p className="my-onboarding-task-description">
                    {task.templateTask.description}
                  </p>
                )}
                <dl className="my-onboarding-task-meta">
                  <div>
                    <dt>Due date</dt>
                    <dd>{formatDate(task.dueAt)}</dd>
                  </div>
                  <div>
                    <dt>Completion date</dt>
                    <dd>{formatDate(task.completedAt)}</dd>
                  </div>
                  <div>
                    <dt>Assigned to</dt>
                    <dd>{formatPerson(task.assignedTo)}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
        )}
      </section>
    </section>
  );
}

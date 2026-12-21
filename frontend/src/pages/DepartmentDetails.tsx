import axios from "axios";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../api/axios";
import "./DepartmentDetails.css";

interface DepartmentRecord {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

type EmployeeStatus = "ONBOARDING" | "ACTIVE" | "NOTICE_PERIOD" | "EXITED";

interface DepartmentEmployee {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  designation: string;
  status: EmployeeStatus;
}

interface DepartmentDetailsRecord extends DepartmentRecord {
  employees: DepartmentEmployee[];
  employeeCount: number;
}

interface DepartmentResponse {
  data: DepartmentDetailsRecord;
}

interface DepartmentMutationResponse {
  data: DepartmentRecord;
}

interface ApiErrorResponse {
  error?: unknown;
  details?: unknown;
  code?: unknown;
}

interface DepartmentEditValues {
  name: string;
  code: string;
  description: string;
  isActive: boolean;
}

interface DepartmentUpdatePayload {
  name?: string;
  code?: string;
  description?: string | null;
  isActive?: boolean;
}

type DepartmentEditField = keyof DepartmentEditValues;

function getEditValues(department: DepartmentRecord): DepartmentEditValues {
  return {
    name: department.name,
    code: department.code,
    description: department.description ?? "",
    isActive: department.isActive,
  };
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }

  return "We couldn't load this department. Check your connection and try again.";
}

function isDepartmentEditField(field: string): field is DepartmentEditField {
  return field === "name" || field === "code" || field === "description" || field === "isActive";
}

function readUpdateError(error: unknown): {
  message: string;
  fieldErrors: Partial<Record<DepartmentEditField, string>>;
} {
  const fieldErrors: Partial<Record<DepartmentEditField, string>> = {};
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const response = error.response?.data;
    if (response && Array.isArray(response.details)) {
      const details: unknown[] = response.details;
      for (const detail of details) {
        if (
          typeof detail === "object" &&
          detail !== null &&
          "field" in detail &&
          "message" in detail &&
          typeof detail.field === "string" &&
          typeof detail.message === "string" &&
          isDepartmentEditField(detail.field)
        ) {
          const field = detail.field;
          fieldErrors[field] = fieldErrors[field]
            ? `${fieldErrors[field]} ${detail.message}`
            : detail.message;
        }
      }
    }

    const backendError = response?.error;
    const message =
      typeof backendError === "string" && backendError.trim()
        ? backendError
        : error.response?.status === 409
          ? "A department with this name or code already exists."
          : "We couldn't save the department changes. Check the details and try again.";

    if (response?.code === "DUPLICATE_NAME") {
      fieldErrors.name = message;
    } else if (response?.code === "DUPLICATE_CODE") {
      fieldErrors.code = message;
    }

    return { message, fieldErrors };
  }

  return {
    message: "We couldn't save the department changes. Check the details and try again.",
    fieldErrors,
  };
}

function getDeleteErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    if (error.response?.status === 404) {
      return "This department no longer exists. It may already have been deleted.";
    }

    if (error.response?.status === 409) {
      const backendError = error.response.data?.error;
      if (typeof backendError === "string" && backendError.trim()) {
        return backendError;
      }
      return "This department cannot be deleted while employees are assigned to it.";
    }
  }

  return "We couldn't delete this department. Check your connection and try again.";
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatEmployeeStatus(status: EmployeeStatus): string {
  switch (status) {
    case "ONBOARDING":
      return "Onboarding";
    case "NOTICE_PERIOD":
      return "Notice period";
    case "EXITED":
      return "Exited";
    default:
      return "Active";
  }
}

export default function DepartmentDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [department, setDepartment] = useState<DepartmentDetailsRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [editValues, setEditValues] = useState<DepartmentEditValues | null>(null);
  const [editErrors, setEditErrors] = useState<
    Partial<Record<DepartmentEditField, string>>
  >({});
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const updateInFlight = useRef(false);
  const [isDeleteConfirmationOpen, setIsDeleteConfirmationOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState(false);
  const deleteInFlight = useRef(false);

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
      .get<DepartmentResponse>(`/departments/${encodeURIComponent(id)}`)
      .then(({ data }) => {
        if (active) {
          setDepartment(data.data);
          setIsEditing(false);
          setEditValues(null);
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          if (axios.isAxiosError(requestError) && requestError.response?.status === 404) {
            setIsNotFound(true);
            return;
          }
          setLoadError(getErrorMessage(requestError));
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [id, retryCount]);

  useEffect(() => {
    if (!deleteSuccess) return;

    const timeoutId = window.setTimeout(() => {
      navigate("/departments", { replace: true });
    }, 1000);
    return () => window.clearTimeout(timeoutId);
  }, [deleteSuccess, navigate]);

  function handleEditFieldChange<K extends DepartmentEditField>(
    field: K,
    value: DepartmentEditValues[K],
  ): void {
    setEditValues((current) => (current ? { ...current, [field]: value } : current));
    setEditErrors((current) => ({ ...current, [field]: undefined }));
    setUpdateError(null);
  }

  function startEditing(): void {
    if (!department) return;
    setEditValues(getEditValues(department));
    setEditErrors({});
    setUpdateError(null);
    setSuccessMessage(null);
    setIsEditing(true);
  }

  function cancelEditing(): void {
    setIsEditing(false);
    setEditValues(null);
    setEditErrors({});
    setUpdateError(null);
  }

  function buildUpdatePayload(values: DepartmentEditValues): DepartmentUpdatePayload {
    if (!department) return {};
    const payload: DepartmentUpdatePayload = {};
    const name = values.name.trim();
    const code = values.code.trim().toUpperCase();
    const description = values.description.trim();

    if (name !== department.name) payload.name = name;
    if (code !== department.code) payload.code = code;
    if (description !== (department.description ?? "")) {
      payload.description = description || null;
    }
    if (values.isActive !== department.isActive) {
      payload.isActive = values.isActive;
    }
    return payload;
  }

  async function handleUpdateDepartment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!id || !department || !editValues || updateInFlight.current) return;

    const validationErrors: Partial<Record<DepartmentEditField, string>> = {};
    if (!editValues.name.trim()) {
      validationErrors.name = "Department name is required.";
    } else if (editValues.name.trim().length > 100) {
      validationErrors.name = "Department name must be 100 characters or fewer.";
    }
    if (!editValues.code.trim()) {
      validationErrors.code = "Department code is required.";
    } else if (editValues.code.trim().length > 20) {
      validationErrors.code = "Department code must be 20 characters or fewer.";
    }
    if (editValues.description.trim().length > 500) {
      validationErrors.description = "Description must be 500 characters or fewer.";
    }

    setEditErrors(validationErrors);
    setUpdateError(null);
    if (Object.keys(validationErrors).length > 0) return;

    const payload = buildUpdatePayload(editValues);
    if (Object.keys(payload).length === 0) {
      setUpdateError("Make at least one change before saving.");
      return;
    }

    updateInFlight.current = true;
    setIsUpdating(true);
    try {
      const { data } = await api.patch<DepartmentMutationResponse>(
        `/departments/${encodeURIComponent(id)}`,
        payload,
      );
      setDepartment((current) =>
        current ? { ...current, ...data.data } : current,
      );
      setIsEditing(false);
      setEditValues(null);
      setSuccessMessage("Department details were updated successfully.");
    } catch (requestError: unknown) {
      const updateFailure = readUpdateError(requestError);
      setUpdateError(updateFailure.message);
      setEditErrors(updateFailure.fieldErrors);
    } finally {
      updateInFlight.current = false;
      setIsUpdating(false);
    }
  }

  async function handleDeleteDepartment(): Promise<void> {
    if (!id || !department || deleteInFlight.current) return;

    deleteInFlight.current = true;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await api.delete(`/departments/${encodeURIComponent(id)}`);
      setIsDeleteConfirmationOpen(false);
      setDeleteSuccess(true);
    } catch (requestError: unknown) {
      setDeleteError(getDeleteErrorMessage(requestError));
    } finally {
      deleteInFlight.current = false;
      setIsDeleting(false);
    }
  }

  function renderEditField(
    field: Exclude<DepartmentEditField, "isActive">,
    label: string,
    options: { required?: boolean; maxLength: number },
  ) {
    if (!editValues) return null;
    const errorId = `department-edit-${field}-error`;
    return (
      <div className="department-edit-field">
        <label htmlFor={`department-edit-${field}`}>
          <span>{label}</span>
          <span className={options.required ? "department-field-required" : "department-field-optional"}>
            {options.required ? "Required" : "Optional"}
          </span>
        </label>
        {field === "description" ? (
          <textarea
            aria-describedby={editErrors[field] ? errorId : undefined}
            aria-invalid={Boolean(editErrors[field])}
            disabled={isUpdating}
            id={`department-edit-${field}`}
            maxLength={options.maxLength}
            onChange={(event) => handleEditFieldChange(field, event.target.value)}
            rows={4}
            value={editValues[field]}
          />
        ) : (
          <input
            aria-describedby={editErrors[field] ? errorId : undefined}
            aria-invalid={Boolean(editErrors[field])}
            disabled={isUpdating}
            id={`department-edit-${field}`}
            maxLength={options.maxLength}
            onChange={(event) => handleEditFieldChange(field, event.target.value)}
            required={options.required}
            value={editValues[field]}
          />
        )}
        {editErrors[field] && (
          <small className="department-edit-field-error" id={errorId}>
            {editErrors[field]}
          </small>
        )}
      </div>
    );
  }

  return (
    <section className="department-details-page">
      <Link className="department-details-back" to="/departments">
        <span aria-hidden="true">←</span> Back to Departments
      </Link>

      {deleteSuccess ? (
        <section aria-live="polite" className="department-details-state">
          <span className="department-delete-success-mark" aria-hidden="true">
            ✓
          </span>
          <h2>Department deleted</h2>
          <p>
            {department?.name} was deleted successfully. Returning to the department directory...
          </p>
        </section>
      ) : isLoading ? (
        <section aria-live="polite" className="department-details-state">
          <span aria-hidden="true" className="department-details-spinner" />
          Loading department details...
        </section>
      ) : isNotFound ? (
        <section className="department-details-state">
          <h2>Department not found</h2>
          <p>This department may have been removed or the link may be incorrect.</p>
          <button
            onClick={() => setRetryCount((count) => count + 1)}
            type="button"
          >
            Retry
          </button>
        </section>
      ) : loadError || !department ? (
        <section className="department-details-state" role="alert">
          <h2>Unable to load department</h2>
          <p>{loadError ?? "The department details are unavailable."}</p>
          <button
            onClick={() => setRetryCount((count) => count + 1)}
            type="button"
          >
            Retry
          </button>
        </section>
      ) : (
        <>
          {successMessage && (
            <div className="department-details-success" role="status">
              <span>{successMessage}</span>
              <button
                aria-label="Dismiss success message"
                onClick={() => setSuccessMessage(null)}
                type="button"
              >
                ×
              </button>
            </div>
          )}

          <header className="department-details-heading">
            <div>
              <span className="department-details-eyebrow">DEPARTMENT RECORD</span>
              <h2>{department.name}</h2>
              <p>{department.code}</p>
            </div>
            <div className="department-details-heading-actions">
              <span
                className={`department-details-status ${
                  department.isActive ? "is-active" : "is-inactive"
                }`}
              >
                {department.isActive ? "Active" : "Inactive"}
              </span>
              {!isEditing && (
                <>
                  <button
                    className="department-details-edit-button"
                    onClick={startEditing}
                    type="button"
                  >
                    Edit Department
                  </button>
                  <button
                    className="department-details-delete-button"
                    onClick={() => {
                      setDeleteError(null);
                      setIsDeleteConfirmationOpen(true);
                    }}
                    type="button"
                  >
                    Delete Department
                  </button>
                </>
              )}
            </div>
          </header>

          {isEditing && editValues ? (
            <section
              aria-labelledby="department-edit-title"
              className="department-details-card"
            >
              <header className="department-details-card-heading">
                <h3 id="department-edit-title">Edit department</h3>
                <p>Update the department information below.</p>
              </header>
              <form className="department-edit-form" onSubmit={handleUpdateDepartment} noValidate>
                <div className="department-edit-grid">
                  {renderEditField("name", "Department Name", {
                    required: true,
                    maxLength: 100,
                  })}
                  {renderEditField("code", "Department Code", {
                    required: true,
                    maxLength: 20,
                  })}
                  {renderEditField("description", "Description", {
                    required: false,
                    maxLength: 500,
                  })}
                  <div className="department-edit-field">
                    <label htmlFor="department-edit-status">Status</label>
                    <select
                      disabled={isUpdating}
                      id="department-edit-status"
                      onChange={(event) =>
                        handleEditFieldChange("isActive", event.target.value === "active")
                      }
                      value={editValues.isActive ? "active" : "inactive"}
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                {updateError && (
                  <div className="department-edit-submit-error" role="alert">
                    {updateError}
                  </div>
                )}

                <footer className="department-edit-actions">
                  <button
                    className="department-details-cancel-button"
                    disabled={isUpdating}
                    onClick={cancelEditing}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="department-details-edit-button"
                    disabled={isUpdating}
                    type="submit"
                  >
                    {isUpdating ? "Saving changes..." : "Save changes"}
                  </button>
                </footer>
              </form>
            </section>
          ) : (
            <section
              aria-labelledby="department-details-card-title"
              className="department-details-card"
            >
              <header className="department-details-card-heading">
                <h3 id="department-details-card-title">Department information</h3>
                <p>Organization details and record timestamps.</p>
              </header>
              <dl className="department-details-grid">
                <div>
                  <dt>Department name</dt>
                  <dd>{department.name}</dd>
                </div>
                <div>
                  <dt>Department code</dt>
                  <dd>{department.code}</dd>
                </div>
                <div className="department-details-description">
                  <dt>Description</dt>
                  <dd>{department.description || "No description provided"}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>{department.isActive ? "Active" : "Inactive"}</dd>
                </div>
                <div>
                  <dt>Created</dt>
                  <dd>{formatDate(department.createdAt)}</dd>
                </div>
                <div>
                  <dt>Last updated</dt>
                  <dd>{formatDate(department.updatedAt)}</dd>
                </div>
              </dl>
            </section>
          )}

          <section
            aria-labelledby="department-employees-title"
            className="department-details-card"
          >
            <header className="department-details-card-heading department-employees-heading">
              <div>
                <h3 id="department-employees-title">Employees</h3>
                <p>
                  {department.employeeCount}{" "}
                  {department.employeeCount === 1 ? "employee" : "employees"} assigned
                  to this department.
                </p>
              </div>
              <span
                aria-label={`${department.employeeCount} employees`}
                className="department-employee-count"
              >
                {department.employeeCount}
              </span>
            </header>

            {department.employees.length === 0 ? (
              <div className="department-employees-empty">
                <strong>No employees assigned</strong>
                <span>Employees assigned to this department will appear here.</span>
              </div>
            ) : (
              <ul className="department-employee-list">
                {department.employees.map((employee) => {
                  const fullName = `${employee.firstName} ${employee.lastName}`;
                  return (
                    <li className="department-employee-card" key={employee.id}>
                      <div className="department-employee-heading">
                        <div>
                          <h4>{fullName}</h4>
                          <span>{employee.employeeNumber}</span>
                        </div>
                        <span
                          className={`department-employee-status department-employee-status-${employee.status.toLowerCase().replace("_", "-")}`}
                        >
                          {formatEmployeeStatus(employee.status)}
                        </span>
                      </div>
                      <dl className="department-employee-details">
                        <div>
                          <dt>Designation</dt>
                          <dd>{employee.designation}</dd>
                        </div>
                        <div>
                          <dt>Work email</dt>
                          <dd>
                            <a href={`mailto:${employee.workEmail}`}>
                              {employee.workEmail}
                            </a>
                          </dd>
                        </div>
                      </dl>
                      <Link
                        aria-label={`View ${fullName}'s employee details`}
                        className="department-employee-link"
                        to={`/employees/${encodeURIComponent(employee.id)}`}
                      >
                        View employee details <span aria-hidden="true">→</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {isDeleteConfirmationOpen && !isEditing && (
            <div className="department-delete-backdrop">
              <section
                aria-describedby="department-delete-description"
                aria-labelledby="department-delete-title"
                aria-modal="true"
                className="department-delete-dialog"
                role="dialog"
              >
                <h3 id="department-delete-title">Delete department?</h3>
                <p id="department-delete-description">
                  Are you sure you want to delete <strong>{department.name}</strong>?
                </p>
                <p className="department-delete-warning">
                  This action cannot be undone. Departments assigned to employees cannot be deleted.
                </p>
                {deleteError && (
                  <div className="department-delete-error" role="alert">
                    {deleteError}
                  </div>
                )}
                <div className="department-delete-actions">
                  <button
                    className="department-details-cancel-button"
                    disabled={isDeleting}
                    onClick={() => {
                      setIsDeleteConfirmationOpen(false);
                      setDeleteError(null);
                    }}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="department-details-delete-button"
                    disabled={isDeleting}
                    onClick={() => void handleDeleteDepartment()}
                    type="button"
                  >
                    {isDeleting ? "Deleting department..." : "Delete Department"}
                  </button>
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </section>
  );
}

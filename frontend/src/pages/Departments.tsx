import axios from "axios";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";
import "./Departments.css";

interface DepartmentRecord {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
}

interface DepartmentListResponse {
  data: DepartmentRecord[];
}

interface DepartmentResponse {
  data: DepartmentRecord;
}

interface ApiErrorResponse {
  error?: unknown;
  details?: unknown;
  code?: unknown;
}

interface CreateDepartmentFormValues {
  name: string;
  code: string;
  description: string;
  isActive: boolean;
}

type CreateDepartmentField = keyof CreateDepartmentFormValues;

function isCreateDepartmentField(field: string): field is CreateDepartmentField {
  return field === "name" || field === "code" || field === "description" || field === "isActive";
}

function createEmptyDepartmentForm(): CreateDepartmentFormValues {
  return {
    name: "",
    code: "",
    description: "",
    isActive: true,
  };
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }

  return "We couldn't load the departments. Check your connection and try again.";
}

function readCreateDepartmentError(error: unknown): {
  message: string;
  fieldErrors: Partial<Record<CreateDepartmentField, string>>;
} {
  const fieldErrors: Partial<Record<CreateDepartmentField, string>> = {};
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
          isCreateDepartmentField(detail.field)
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
          : "We couldn't add this department. Check the details and try again.";

    if (response?.code === "DUPLICATE_NAME") {
      fieldErrors.name = message;
    } else if (response?.code === "DUPLICATE_CODE") {
      fieldErrors.code = message;
    }

    return { message, fieldErrors };
  }

  return {
    message: "We couldn't add this department. Check the details and try again.",
    fieldErrors,
  };
}

export default function Departments() {
  const [departments, setDepartments] = useState<DepartmentRecord[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [formValues, setFormValues] = useState<CreateDepartmentFormValues>(
    createEmptyDepartmentForm,
  );
  const [formErrors, setFormErrors] = useState<
    Partial<Record<CreateDepartmentField, string>>
  >({});
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const createInFlight = useRef(false);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    void api
      .get<DepartmentListResponse>("/departments")
      .then(({ data }) => {
        if (active) {
          setDepartments(data.data);
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getErrorMessage(requestError));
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
  }, [retryCount]);

  const departmentCount = departments?.length ?? "—";

  function handleFormFieldChange<K extends CreateDepartmentField>(
    field: K,
    value: CreateDepartmentFormValues[K],
  ): void {
    setFormValues((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
    setCreateError(null);
  }

  function openAddDepartmentForm(): void {
    setFormValues(createEmptyDepartmentForm());
    setFormErrors({});
    setCreateError(null);
    setSuccessMessage(null);
    setIsAddFormOpen(true);
  }

  async function handleCreateDepartment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (createInFlight.current) return;

    const validationErrors: Partial<Record<CreateDepartmentField, string>> = {};
    if (!formValues.name.trim()) {
      validationErrors.name = "Department name is required.";
    } else if (formValues.name.trim().length > 100) {
      validationErrors.name = "Department name must be 100 characters or fewer.";
    }
    if (!formValues.code.trim()) {
      validationErrors.code = "Department code is required.";
    } else if (formValues.code.trim().length > 20) {
      validationErrors.code = "Department code must be 20 characters or fewer.";
    }
    if (formValues.description.trim().length > 500) {
      validationErrors.description = "Description must be 500 characters or fewer.";
    }

    setFormErrors(validationErrors);
    setCreateError(null);
    if (Object.keys(validationErrors).length > 0) return;

    createInFlight.current = true;
    setIsCreating(true);
    try {
      const payload = {
        name: formValues.name.trim(),
        code: formValues.code.trim().toUpperCase(),
        ...(formValues.description.trim()
          ? { description: formValues.description.trim() }
          : {}),
        isActive: formValues.isActive,
      };
      const { data } = await api.post<DepartmentResponse>("/departments", payload);
      setIsAddFormOpen(false);
      setSuccessMessage(`${data.data.name} was added successfully.`);
      setRetryCount((count) => count + 1);
    } catch (requestError: unknown) {
      const createFailure = readCreateDepartmentError(requestError);
      setCreateError(createFailure.message);
      setFormErrors(createFailure.fieldErrors);
    } finally {
      createInFlight.current = false;
      setIsCreating(false);
    }
  }

  return (
    <section className="departments-page">
      <header className="departments-page-heading">
        <div>
          <span className="departments-eyebrow">ORGANIZATION</span>
          <h2>Departments</h2>
          <p>Manage your organization&apos;s departments.</p>
        </div>
        <div className="departments-heading-actions">
          <div aria-label="Department count" className="departments-count-card">
            <span>Departments</span>
            <strong>{departmentCount}</strong>
          </div>
          <button
            className="departments-add-button"
            onClick={openAddDepartmentForm}
            type="button"
          >
            <span aria-hidden="true">+</span>
            Add Department
          </button>
        </div>
      </header>

      {successMessage && (
        <div className="departments-success-message" role="status">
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

      <section aria-label="Department directory" className="departments-directory-card">
        <div className="departments-table-container">
          <table className="departments-table">
            <thead>
              <tr>
                <th scope="col">Department Name</th>
                <th scope="col">Department Code</th>
                <th scope="col">Description</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td className="departments-table-message" colSpan={5}>
                    <span aria-live="polite" className="departments-loading">
                      <span aria-hidden="true" className="departments-spinner" />
                      Loading departments...
                    </span>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td className="departments-table-message" colSpan={5}>
                    <div className="departments-error" role="alert">
                      <p>{error}</p>
                      <button
                        className="departments-retry-button"
                        onClick={() => setRetryCount((count) => count + 1)}
                        type="button"
                      >
                        Retry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : !departments || departments.length === 0 ? (
                <tr>
                  <td className="departments-table-message" colSpan={5}>
                    <div className="departments-empty-state">
                      <strong>No departments yet</strong>
                      <span>There are no department records to display.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                departments.map((department) => (
                  <tr key={department.id}>
                    <td className="departments-name" data-label="Department Name">
                      {department.name}
                    </td>
                    <td data-label="Department Code">
                      <span className="departments-code">{department.code}</span>
                    </td>
                    <td className="departments-description" data-label="Description">
                      {department.description || "—"}
                    </td>
                    <td data-label="Status">
                      <span
                        className={`departments-status-badge ${
                          department.isActive ? "is-active" : "is-inactive"
                        }`}
                      >
                        {department.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <Link
                        aria-label={`View ${department.name}`}
                        className="departments-view-link"
                        to={`/departments/${encodeURIComponent(department.id)}`}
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
      </section>

      {isAddFormOpen && (
        <div className="department-modal-backdrop">
          <section
            aria-describedby="department-form-description"
            aria-labelledby="department-form-title"
            aria-modal="true"
            className="department-form-dialog"
            role="dialog"
          >
            <header className="department-form-header">
              <div>
                <span className="departments-eyebrow">ORGANIZATION</span>
                <h2 id="department-form-title">Add department</h2>
                <p id="department-form-description">
                  Enter the department details. Name and code are required.
                </p>
              </div>
              <button
                aria-label="Close Add Department form"
                className="department-form-close"
                disabled={isCreating}
                onClick={() => setIsAddFormOpen(false)}
                type="button"
              >
                ×
              </button>
            </header>

            <form className="department-form" onSubmit={handleCreateDepartment} noValidate>
              <div className="department-form-grid">
                <div className="department-form-field">
                  <label htmlFor="department-name">
                    <span>Department Name</span>
                    <span className="department-field-required">Required</span>
                  </label>
                  <input
                    aria-describedby={formErrors.name ? "department-name-error" : undefined}
                    aria-invalid={Boolean(formErrors.name)}
                    autoComplete="organization-title"
                    disabled={isCreating}
                    id="department-name"
                    maxLength={100}
                    onChange={(event) => handleFormFieldChange("name", event.target.value)}
                    required
                    value={formValues.name}
                  />
                  {formErrors.name && (
                    <small className="department-field-error" id="department-name-error">
                      {formErrors.name}
                    </small>
                  )}
                </div>

                <div className="department-form-field">
                  <label htmlFor="department-code">
                    <span>Department Code</span>
                    <span className="department-field-required">Required</span>
                  </label>
                  <input
                    aria-describedby={formErrors.code ? "department-code-error" : undefined}
                    aria-invalid={Boolean(formErrors.code)}
                    autoComplete="off"
                    disabled={isCreating}
                    id="department-code"
                    maxLength={20}
                    onChange={(event) => handleFormFieldChange("code", event.target.value)}
                    required
                    value={formValues.code}
                  />
                  {formErrors.code && (
                    <small className="department-field-error" id="department-code-error">
                      {formErrors.code}
                    </small>
                  )}
                </div>

                <div className="department-form-field department-form-field-wide">
                  <label htmlFor="department-description">
                    <span>Description</span>
                    <span className="department-field-optional">Optional</span>
                  </label>
                  <textarea
                    aria-describedby={
                      formErrors.description ? "department-description-error" : undefined
                    }
                    aria-invalid={Boolean(formErrors.description)}
                    disabled={isCreating}
                    id="department-description"
                    maxLength={500}
                    onChange={(event) =>
                      handleFormFieldChange("description", event.target.value)
                    }
                    rows={4}
                    value={formValues.description}
                  />
                  {formErrors.description && (
                    <small
                      className="department-field-error"
                      id="department-description-error"
                    >
                      {formErrors.description}
                    </small>
                  )}
                </div>

                <label className="department-active-field" htmlFor="department-is-active">
                  <input
                    checked={formValues.isActive}
                    disabled={isCreating}
                    id="department-is-active"
                    onChange={(event) =>
                      handleFormFieldChange("isActive", event.target.checked)
                    }
                    type="checkbox"
                  />
                  <span>
                    <strong>Active department</strong>
                    <small>Allow this department to be used in the organization.</small>
                  </span>
                </label>
              </div>

              {createError && (
                <div className="department-form-submit-error" role="alert">
                  {createError}
                </div>
              )}

              <footer className="department-form-actions">
                <button
                  className="department-form-cancel"
                  disabled={isCreating}
                  onClick={() => setIsAddFormOpen(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="departments-add-button"
                  disabled={isCreating}
                  type="submit"
                >
                  {isCreating ? "Adding department..." : "Add Department"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

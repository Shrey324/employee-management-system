import axios from "axios";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import "./Employees.css";

type EmployeeStatus = "ONBOARDING" | "ACTIVE" | "NOTICE_PERIOD" | "EXITED";

interface EmployeeRecord {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  designation: string;
  department: {
    id: string;
    name: string;
    code: string;
  } | null;
  status: EmployeeStatus;
}

interface EmployeePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface EmployeeListResponse {
  data: EmployeeRecord[];
  pagination: EmployeePagination;
}

interface DepartmentOption {
  id: string;
  name: string;
}

interface DepartmentListResponse {
  data: DepartmentOption[];
}

interface EmployeeDesignationsResponse {
  data: string[];
}

interface CreateEmployeeResponse {
  data: EmployeeRecord;
  temporaryPassword: string;
}

interface CreatedEmployeeCredentials {
  employeeName: string;
  workEmail: string;
  temporaryPassword: string;
}

interface ApiErrorResponse {
  error?: unknown;
  details?: unknown;
}

interface EmployeeListParams {
  page: number;
  limit: number;
  search?: string;
  status?: EmployeeStatus;
}

interface CreateEmployeeLookups {
  departments: DepartmentOption[];
  designations: string[];
}

type CreateEmployeeLookupState =
  | {
      requestKey: string;
      status: "success";
      data: CreateEmployeeLookups;
    }
  | {
      requestKey: string;
      status: "error";
      error: string;
    };

interface CreateEmployeeFormValues {
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  personalEmail: string;
  phone: string;
  address: string;
  designation: string;
  departmentId: string;
  managerId: string;
  hireDate: string;
  employmentEndDate: string;
  status: EmployeeStatus;
}

interface CreateEmployeePayload {
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  designation: string;
  hireDate: string;
  status: EmployeeStatus;
  personalEmail?: string;
  phone?: string;
  address?: string;
  departmentId?: string;
  managerId?: string;
  employmentEndDate?: string;
}

interface EmployeeFormFieldProps {
  id: EmployeeTextFieldName;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: "text" | "email" | "date" | "tel";
  maxLength?: number;
  hint?: string;
  error?: string;
  autoComplete?: string;
}

type EmployeeTextFieldName = Exclude<keyof CreateEmployeeFormValues, "status">;

const pageSize = 20;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function createEmptyEmployeeForm(): CreateEmployeeFormValues {
  return {
    employeeNumber: "",
    firstName: "",
    lastName: "",
    workEmail: "",
    personalEmail: "",
    phone: "",
    address: "",
    designation: "",
    departmentId: "",
    managerId: "",
    hireDate: "",
    employmentEndDate: "",
    status: "ONBOARDING",
  };
}

const statusOptions: Array<{ value: EmployeeStatus; label: string }> = [
  { value: "ONBOARDING", label: "Onboarding" },
  { value: "ACTIVE", label: "Active" },
  { value: "NOTICE_PERIOD", label: "Notice period" },
  { value: "EXITED", label: "Exited" },
];

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }

  return "We couldn't load the employee directory. Check your connection and try again.";
}

function getLookupErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }
  return "We couldn't load departments and designations. Check your connection and retry.";
}

function formatStatus(status: EmployeeStatus): string {
  return statusOptions.find((option) => option.value === status)?.label ?? status;
}

function validateCreateEmployee(
  values: CreateEmployeeFormValues,
  designation: string,
): Partial<Record<keyof CreateEmployeeFormValues, string>> {
  const errors: Partial<Record<keyof CreateEmployeeFormValues, string>> = {};
  const requiredTextFields: Array<{
    field: "employeeNumber" | "firstName" | "lastName";
    label: string;
    maxLength: number;
  }> = [
      { field: "employeeNumber", label: "Employee number", maxLength: 50 },
      { field: "firstName", label: "First name", maxLength: 100 },
      { field: "lastName", label: "Last name", maxLength: 100 },
    ];

  for (const { field, label, maxLength } of requiredTextFields) {
    const value = values[field].trim();
    if (!value) {
      errors[field] = `${label} is required.`;
    } else if (value.length > maxLength) {
      errors[field] = `${label} must be ${maxLength} characters or fewer.`;
    }
  }

  const normalizedDesignation = designation.trim();
  if (!normalizedDesignation) {
    errors.designation = "Designation is required.";
  } else if (normalizedDesignation.length > 100) {
    errors.designation = "Designation must be 100 characters or fewer.";
  }

  const workEmail = values.workEmail.trim();
  if (!workEmail) {
    errors.workEmail = "Work email is required.";
  } else if (workEmail.length > 254 || !emailPattern.test(workEmail)) {
    errors.workEmail = "Enter a valid work email address.";
  }

  const personalEmail = values.personalEmail.trim();
  if (
    personalEmail &&
    (personalEmail.length > 254 || !emailPattern.test(personalEmail))
  ) {
    errors.personalEmail = "Enter a valid personal email address.";
  }

  const phone = values.phone.trim();

  if (phone && !/^\d{10}$/.test(phone)) {
    errors.phone = "Mobile number must be exactly 10 digits.";
  }

  if (values.address.trim().length > 500) {
    errors.address = "Address must be 500 characters or fewer.";
  } else if (values.address.trim().length === 0 && values.address.length > 0) {
    errors.address = "Address cannot contain only spaces.";
  }

  if (values.departmentId.trim() && !uuidPattern.test(values.departmentId.trim())) {
    errors.departmentId = "Enter a valid department UUID or leave this blank.";
  }

  if (values.managerId.trim() && !uuidPattern.test(values.managerId.trim())) {
    errors.managerId = "Enter a valid manager UUID or leave this blank.";
  }

  if (!values.hireDate) {
    errors.hireDate = "Hire date is required.";
  }

  if (values.employmentEndDate && !/^\d{4}-\d{2}-\d{2}$/.test(values.employmentEndDate)) {
    errors.employmentEndDate = "Enter a valid employment end date.";
  } else if (
    values.hireDate &&
    values.employmentEndDate &&
    values.employmentEndDate < values.hireDate
  ) {
    errors.employmentEndDate = "End date cannot be earlier than hire date.";
  }

  return errors;
}

function readCreateEmployeeError(error: unknown): {
  message: string;
  fieldErrors: Partial<Record<keyof CreateEmployeeFormValues, string>>;
} {
  const fieldErrors: Partial<Record<keyof CreateEmployeeFormValues, string>> = {};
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
          isEmployeeFormField(detail.field)
        ) {
          const field = detail.field;
          fieldErrors[field] = fieldErrors[field]
            ? `${fieldErrors[field]} ${detail.message}`
            : detail.message;
        }
      }
    }

    if (typeof response?.error === "string" && response.error.trim()) {
      return { message: response.error, fieldErrors };
    }
  }

  return {
    message: "We couldn't add this employee. Check the details and try again.",
    fieldErrors,
  };
}

function isEmployeeFormField(field: string): field is keyof CreateEmployeeFormValues {
  return Object.prototype.hasOwnProperty.call(createEmptyEmployeeForm(), field);
}

function EmployeeFormField({
  id,
  label,
  value,
  onChange,
  required = false,
  type = "text",
  maxLength,
  hint,
  error,
  autoComplete,
}: EmployeeFormFieldProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <div className="employee-form-field">
      <label htmlFor={`new-employee-${id}`}>
        <span>{label}</span>
        <span className={required ? "employee-field-required" : "employee-field-optional"}>
          {required ? "Required" : "Optional"}
        </span>
      </label>
      <input
        aria-describedby={[hint ? hintId : null, error ? errorId : null]
          .filter(Boolean)
          .join(" ") || undefined}
        aria-invalid={Boolean(error)}
        autoComplete={autoComplete}
        autoFocus={id === "employeeNumber"}
        id={`new-employee-${id}`}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        type={type}
        value={value}
      />
      {hint && (
        <small className="employee-field-hint" id={hintId}>
          {hint}
        </small>
      )}
      {error && (
        <small className="employee-field-error" id={errorId}>
          {error}
        </small>
      )}
    </div>
  );
}

export default function Employees() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [pagination, setPagination] = useState<EmployeePagination | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<EmployeeStatus | "">("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [formValues, setFormValues] = useState<CreateEmployeeFormValues>(
    createEmptyEmployeeForm,
  );
  const [otherDesignation, setOtherDesignation] = useState("");
  const [isOtherDesignation, setIsOtherDesignation] = useState(false);
  const [formErrors, setFormErrors] = useState<
    Partial<Record<keyof CreateEmployeeFormValues, string>>
  >({});
  const [lookupState, setLookupState] = useState<CreateEmployeeLookupState | null>(null);
  const [lookupRetryCount, setLookupRetryCount] = useState(0);
  const [createError, setCreateError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [createdEmployeeCredentials, setCreatedEmployeeCredentials] =
    useState<CreatedEmployeeCredentials | null>(null);
  const [isCopyingPassword, setIsCopyingPassword] = useState(false);
  const [passwordCopyFeedback, setPasswordCopyFeedback] = useState<
    "copied" | "failed" | null
  >(null);

  const canCreateEmployee = user?.role === "ADMIN" || user?.role === "HR";
  const lookupRequestKey = `${user?.id ?? ""}:${lookupRetryCount}`;

  useEffect(() => {
    if (!isAddFormOpen || !canCreateEmployee) return;

    let active = true;
    void Promise.all([
      api.get<DepartmentListResponse>("/departments"),
      api.get<EmployeeDesignationsResponse>("/employees/designations"),
    ])
      .then(([departmentResponse, designationResponse]) => {
        if (!active) return;

        const normalizedDesignations = new Map<string, string>();
        for (const designation of designationResponse.data.data) {
          const trimmedDesignation = designation.trim();
          if (!trimmedDesignation) continue;
          const key = trimmedDesignation.toLowerCase();
          if (!normalizedDesignations.has(key)) {
            normalizedDesignations.set(key, trimmedDesignation);
          }
        }

        setLookupState({
          requestKey: lookupRequestKey,
          status: "success",
          data: {
            departments: departmentResponse.data.data,
            designations: [...normalizedDesignations.values()].sort((first, second) =>
              first.localeCompare(second),
            ),
          },
        });
      })
      .catch((requestError: unknown) => {
        if (active) {
          setLookupState({
            requestKey: lookupRequestKey,
            status: "error",
            error: getLookupErrorMessage(requestError),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [isAddFormOpen, canCreateEmployee, lookupRequestKey]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    const timeoutId = window.setTimeout(() => {
      const params: EmployeeListParams = { page, limit: pageSize };
      const normalizedSearch = search.trim();
      if (normalizedSearch) params.search = normalizedSearch;
      if (status) params.status = status;

      void api
        .get<EmployeeListResponse>("/employees", { params })
        .then(({ data }) => {
          if (active) {
            setEmployees(data.data);
            setPagination(data.pagination);
          }
        })
        .catch((requestError: unknown) => {
          if (active) {
            setEmployees([]);
            setPagination(null);
            setError(getErrorMessage(requestError));
          }
        })
        .finally(() => {
          if (active) {
            setIsLoading(false);
          }
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [page, search, status, retryCount]);

  const currentLookupState =
    lookupState?.requestKey === lookupRequestKey ? lookupState : null;
  const lookupsLoading = isAddFormOpen && currentLookupState === null;
  const lookupError =
    currentLookupState?.status === "error" ? currentLookupState.error : null;
  const formLookups =
    currentLookupState?.status === "success" ? currentLookupState.data : null;

  function handleSearchChange(value: string): void {
    setSearch(value);
    setPage(1);
  }

  function handleStatusChange(value: EmployeeStatus | ""): void {
    setStatus(value);
    setPage(1);
  }

  function handleFormFieldChange<K extends keyof CreateEmployeeFormValues>(
    field: K,
    value: CreateEmployeeFormValues[K],
  ): void {
    setFormValues((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
    setCreateError(null);
  }

  function openAddEmployeeForm(): void {
    setFormValues(createEmptyEmployeeForm());
    setOtherDesignation("");
    setIsOtherDesignation(false);
    setLookupRetryCount((count) => count + 1);
    setFormErrors({});
    setCreateError(null);
    setSuccessMessage(null);
    setIsAddFormOpen(true);
  }

  function closeTemporaryPasswordDialog(): void {
    setCreatedEmployeeCredentials(null);
    setIsCopyingPassword(false);
    setPasswordCopyFeedback(null);
  }

  async function copyTemporaryPassword(): Promise<void> {
  if (!createdEmployeeCredentials || isCopyingPassword) return;

  setIsCopyingPassword(true);
  setPasswordCopyFeedback(null);

  const password = createdEmployeeCredentials.temporaryPassword;

  try {
    const input = document.createElement("textarea");
    input.value = password;
    input.readOnly = true;
    input.style.position = "fixed";
    input.style.top = "0";
    input.style.left = "0";
    input.style.opacity = "0";

    document.body.appendChild(input);
    input.focus();
    input.select();
    input.setSelectionRange(0, password.length);

    const copied = document.execCommand("copy");
    input.remove();

    setPasswordCopyFeedback(copied ? "copied" : "failed");
  } catch {
    setPasswordCopyFeedback("failed");
  } finally {
    setIsCopyingPassword(false);
  }
}

  async function handleCreateEmployee(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!canCreateEmployee || isCreating) return;

    const designation = isOtherDesignation
      ? otherDesignation.trim()
      : formValues.designation.trim();
    const validationErrors = validateCreateEmployee(formValues, designation);
    if (
      isOtherDesignation &&
      designation &&
      formLookups?.designations.some(
        (existingDesignation) =>
          existingDesignation.toLowerCase() === designation.toLowerCase(),
      )
    ) {
      validationErrors.designation =
        "This designation already exists. Select it from the list instead.";
    }
    setFormErrors(validationErrors);
    setCreateError(null);
    if (Object.keys(validationErrors).length > 0) return;

    const payload: CreateEmployeePayload = {
      employeeNumber: formValues.employeeNumber.trim(),
      firstName: formValues.firstName.trim(),
      lastName: formValues.lastName.trim(),
      workEmail: formValues.workEmail.trim(),
      designation,
      hireDate: formValues.hireDate,
      status: formValues.status,
      ...(formValues.personalEmail.trim()
        ? { personalEmail: formValues.personalEmail.trim() }
        : {}),
      ...(formValues.phone.trim() ? { phone: formValues.phone.trim() } : {}),
      ...(formValues.address.trim() ? { address: formValues.address.trim() } : {}),
      ...(formValues.departmentId.trim()
        ? { departmentId: formValues.departmentId.trim() }
        : {}),
      ...(formValues.managerId.trim()
        ? { managerId: formValues.managerId.trim() }
        : {}),
      ...(formValues.employmentEndDate
        ? { employmentEndDate: formValues.employmentEndDate }
        : {}),
    };

    setIsCreating(true);
    try {
      const { data } = await api.post<CreateEmployeeResponse>("/employees", payload);
      setIsAddFormOpen(false);
      setCreatedEmployeeCredentials({
        employeeName: `${data.data.firstName} ${data.data.lastName}`,
        workEmail: data.data.workEmail,
        temporaryPassword: data.temporaryPassword,
      });
      setPasswordCopyFeedback(null);
      setSuccessMessage(
        `${payload.firstName} ${payload.lastName} was added successfully.`,
      );
      setRetryCount((count) => count + 1);
    } catch (requestError: unknown) {
      const createFailure = readCreateEmployeeError(requestError);
      setCreateError(createFailure.message);
      setFormErrors(createFailure.fieldErrors);
    } finally {
      setIsCreating(false);
    }
  }

  const totalEmployees = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 0;
  const firstRecord = totalEmployees === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastRecord = Math.min(page * pageSize, totalEmployees);

  function renderTextField(
    id: EmployeeTextFieldName,
    label: string,
    options: Omit<EmployeeFormFieldProps, "id" | "label" | "value" | "onChange" | "error"> = {},
  ) {
    return (
      <EmployeeFormField
        {...options}
        error={formErrors[id]}
        id={id}
        label={label}
        onChange={(value) => handleFormFieldChange(id, value)}
        value={formValues[id]}
      />
    );
  }

  return (
    <section className="employees-page">
      <header className="employees-page-heading">
        <div>
          <span className="employees-eyebrow">PEOPLE</span>
          <h2>Employee directory</h2>
          <p>Search and review employee information.</p>
        </div>
        <div className="employees-heading-actions">
          {canCreateEmployee && (
            <button
              className="employees-add-button"
              onClick={openAddEmployeeForm}
              type="button"
            >
              <span aria-hidden="true">+</span>
              Add Employee
            </button>
          )}
          <div aria-live="polite" className="employees-count-card">
            <span>Employees</span>
            <strong>{pagination ? totalEmployees.toLocaleString() : "—"}</strong>
          </div>
        </div>
      </header>

      {successMessage && (
        <div className="employees-success-message" role="status">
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

      <section aria-label="Employee directory" className="employees-directory-card">
        <div className="employees-toolbar">
          <label className="employees-search" htmlFor="employee-search">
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
              id="employee-search"
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Search name, number or email"
              type="search"
              value={search}
            />
          </label>

          <label className="employees-status-filter" htmlFor="employee-status">
            <span>Status</span>
            <select
              id="employee-status"
              onChange={(event) =>
                handleStatusChange(event.target.value as EmployeeStatus | "")
              }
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

        <div className="employees-table-container">
          <table className="employees-table">
            <thead>
              <tr>
                <th scope="col">Employee</th>
                <th scope="col">Employee number</th>
                <th scope="col">Work email</th>
                <th scope="col">Designation</th>
                <th scope="col">Department</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td className="employees-table-message" colSpan={7}>
                    <span aria-live="polite" className="employees-loading">
                      <span aria-hidden="true" className="employees-spinner" />
                      Loading employees...
                    </span>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td className="employees-table-message" colSpan={7}>
                    <div className="employees-error" role="alert">
                      <p>{error}</p>
                      <button
                        className="employees-retry-button"
                        onClick={() => setRetryCount((count) => count + 1)}
                        type="button"
                      >
                        Retry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td className="employees-table-message" colSpan={7}>
                    <div className="employees-empty-state">
                      <strong>No employees found</strong>
                      <span>
                        {search || status
                          ? "Try changing your search or status filter."
                          : "There are no employee records to display."}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                employees.map((employee) => (
                  <tr key={employee.id}>
                    <td data-label="Employee">
                      <span className="employees-name">
                        {employee.firstName} {employee.lastName}
                      </span>
                    </td>
                    <td data-label="Employee number">{employee.employeeNumber}</td>
                    <td data-label="Work email">
                      <a className="employees-email" href={`mailto:${employee.workEmail}`}>
                        {employee.workEmail}
                      </a>
                    </td>
                    <td data-label="Designation">{employee.designation}</td>
                    <td data-label="Department">
                      {employee.department?.name ?? "Unassigned"}
                    </td>
                    <td data-label="Status">
                      <span
                        className={`employee-status-badge employee-status-${employee.status.toLowerCase().replace("_", "-")}`}
                      >
                        {formatStatus(employee.status)}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <Link
                        aria-label={`View ${employee.firstName} ${employee.lastName}`}
                        className="employees-view-link"
                        to={`/employees/${employee.id}`}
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

        {!error && !isLoading && employees.length > 0 && (
          <footer className="employees-pagination">
            <span>
              Showing {firstRecord}–{lastRecord} of {totalEmployees} employees
            </span>
            <div className="employees-pagination-controls">
              <button
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage((currentPage) => Math.max(1, currentPage - 1))}
                type="button"
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                aria-label="Next page"
                disabled={page >= totalPages}
                onClick={() => setPage((currentPage) => currentPage + 1)}
                type="button"
              >
                Next
              </button>
            </div>
          </footer>
        )}
      </section>

      {isAddFormOpen && (
        <div className="employee-modal-backdrop">
          <section
            aria-describedby="employee-form-description"
            aria-labelledby="employee-form-title"
            aria-modal="true"
            className="employee-form-dialog"
            role="dialog"
          >
            <header className="employee-form-header">
              <div>
                <span className="employees-eyebrow">EMPLOYEE MANAGEMENT</span>
                <h2 id="employee-form-title">Add employee</h2>
                <p id="employee-form-description">
                  Enter the employee details below. Fields marked optional can be left blank.
                </p>
              </div>
              <button
                aria-label="Close Add Employee form"
                className="employee-form-close"
                disabled={isCreating}
                onClick={() => setIsAddFormOpen(false)}
                type="button"
              >
                ×
              </button>
            </header>

            <form className="employee-form" onSubmit={handleCreateEmployee} noValidate>
              {lookupsLoading && (
                <p aria-live="polite" className="employee-field-hint" role="status">
                  Loading departments and existing designations...
                </p>
              )}
              {lookupError && (
                <div className="employee-form-submit-error" role="alert">
                  <span>{lookupError}</span>{" "}
                  <button
                    className="employees-retry-button"
                    onClick={() => setLookupRetryCount((count) => count + 1)}
                    type="button"
                  >
                    Retry
                  </button>
                </div>
              )}
              <div className="employee-form-grid">
                {renderTextField("employeeNumber", "Employee number", {
                  required: true,
                  maxLength: 50,
                  autoComplete: "off",
                })}
                {renderTextField("firstName", "First name", {
                  required: true,
                  maxLength: 100,
                  autoComplete: "given-name",
                })}
                {renderTextField("lastName", "Last name", {
                  required: true,
                  maxLength: 100,
                  autoComplete: "family-name",
                })}
                {renderTextField("workEmail", "Work email", {
                  required: true,
                  type: "email",
                  maxLength: 254,
                  autoComplete: "work email",
                })}
                {renderTextField("personalEmail", "Personal email", {
                  type: "email",
                  maxLength: 254,
                  autoComplete: "email",
                })}
                {renderTextField("phone", "Phone", {
                  type: "tel",
                  maxLength: 10,
                  autoComplete: "tel",
                })}
                <div className="employee-form-field">
                  <label htmlFor="new-employee-designation">
                    <span>Designation</span>
                    <span className="employee-field-required">Required</span>
                  </label>
                  <select
                    aria-describedby={
                      formErrors.designation
                        ? "designation-error"
                        : "designation-hint"
                    }
                    aria-invalid={Boolean(formErrors.designation)}
                    disabled={lookupsLoading || Boolean(lookupError)}
                    id="new-employee-designation"
                    onChange={(event) => {
                      const selectedDesignation = event.target.value;
                      setFormErrors((current) => ({
                        ...current,
                        designation: undefined,
                      }));
                      if (selectedDesignation === "__OTHER_DESIGNATION__") {
                        setIsOtherDesignation(true);
                        setOtherDesignation("");
                        setFormValues((current) => ({
                          ...current,
                          designation: "",
                        }));
                      } else {
                        setIsOtherDesignation(false);
                        setOtherDesignation("");
                        handleFormFieldChange("designation", selectedDesignation);
                      }
                    }}
                    required
                    value={
                      isOtherDesignation
                        ? "__OTHER_DESIGNATION__"
                        : formValues.designation
                    }
                  >
                    <option value="">
                      {lookupsLoading
                        ? "Loading designations..."
                        : "Select a designation"}
                    </option>
                    {formLookups?.designations.map((designation) => (
                      <option key={designation} value={designation}>
                        {designation}
                      </option>
                    ))}
                    <option value="__OTHER_DESIGNATION__">Other</option>
                  </select>
                  {isOtherDesignation && (
                    <input
                      aria-describedby={
                        formErrors.designation ? "designation-error" : undefined
                      }
                      aria-invalid={Boolean(formErrors.designation)}
                      autoComplete="organization-title"
                      id="new-employee-other-designation"
                      maxLength={100}
                      onChange={(event) => {
                        setOtherDesignation(event.target.value);
                        setFormErrors((current) => ({
                          ...current,
                          designation: undefined,
                        }));
                      }}
                      placeholder="Enter a new designation"
                      required
                      type="text"
                      value={otherDesignation}
                    />
                  )}
                  {!isOtherDesignation && !formErrors.designation && (
                    <small className="employee-field-hint" id="designation-hint">
                      Choose an existing designation or select Other.
                    </small>
                  )}
                  {formErrors.designation && (
                    <small className="employee-field-error" id="designation-error">
                      {formErrors.designation}
                    </small>
                  )}
                </div>
                {renderTextField("hireDate", "Hire date", {
                  required: true,
                  type: "date",
                })}
                {renderTextField("employmentEndDate", "Employment end date", {
                  type: "date",
                })}
                <div className="employee-form-field">
                  <label htmlFor="new-employee-departmentId">
                    <span>Department</span>
                    <span className="employee-field-optional">Optional</span>
                  </label>
                  <select
                    aria-describedby={
                      formErrors.departmentId ? "departmentId-error" : "departmentId-hint"
                    }
                    aria-invalid={Boolean(formErrors.departmentId)}
                    disabled={lookupsLoading || Boolean(lookupError)}
                    id="new-employee-departmentId"
                    onChange={(event) =>
                      handleFormFieldChange("departmentId", event.target.value)
                    }
                    value={formValues.departmentId}
                  >
                    <option value="">
                      {lookupsLoading
                        ? "Loading departments..."
                        : formLookups?.departments.length === 0
                          ? "No departments available"
                          : "Unassigned"}
                    </option>
                    {formLookups?.departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                  {formErrors.departmentId ? (
                    <small className="employee-field-error" id="departmentId-error">
                      {formErrors.departmentId}
                    </small>
                  ) : (
                    <small className="employee-field-hint" id="departmentId-hint">
                      {formLookups?.departments.length === 0
                        ? "Create a department before assigning employees."
                        : "Select a department or leave unassigned."}
                    </small>
                  )}
                </div>
                {renderTextField("managerId", "Manager ID", {
                  hint: "Optional. Enter a valid manager UUID if known.",
                  autoComplete: "off",
                })}
                <div className="employee-form-field">
                  <label htmlFor="new-employee-status">
                    <span>Employment status</span>
                    <span className="employee-field-optional">Optional · defaults to onboarding</span>
                  </label>
                  <select
                    id="new-employee-status"
                    onChange={(event) =>
                      handleFormFieldChange(
                        "status",
                        event.target.value as EmployeeStatus,
                      )
                    }
                    value={formValues.status}
                  >
                    {statusOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="employee-form-field employee-form-field-wide">
                  {renderTextField("address", "Address", {
                    maxLength: 500,
                    hint: "Optional. Maximum 500 characters.",
                  })}
                </div>
              </div>

              {createError && (
                <div className="employee-form-submit-error" role="alert">
                  {createError}
                </div>
              )}

              <footer className="employee-form-actions">
                <button
                  className="employee-form-cancel"
                  disabled={isCreating}
                  onClick={() => setIsAddFormOpen(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="employees-add-button"
                  disabled={isCreating}
                  type="submit"
                >
                  {isCreating ? "Adding employee..." : "Add Employee"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {createdEmployeeCredentials && (
        <div className="employee-modal-backdrop employee-credentials-backdrop">
          <section
            aria-describedby="employee-credentials-warning"
            aria-labelledby="employee-credentials-title"
            aria-modal="true"
            className="employee-form-dialog employee-credentials-dialog"
            role="dialog"
          >
            <header className="employee-form-header">
              <div>
                <span className="employees-eyebrow">EMPLOYEE ACCOUNT</span>
                <h2 id="employee-credentials-title">Employee created</h2>
                <p>The employee can use these credentials to sign in.</p>
              </div>
              <button
                aria-label="Close temporary password dialog"
                className="employee-form-close"
                onClick={closeTemporaryPasswordDialog}
                type="button"
              >
                ×
              </button>
            </header>

            <div className="employee-credentials-content">
              <dl className="employee-credentials-employee">
                <div>
                  <dt>Employee</dt>
                  <dd>{createdEmployeeCredentials.employeeName}</dd>
                </div>
                <div>
                  <dt>Work email</dt>
                  <dd>{createdEmployeeCredentials.workEmail}</dd>
                </div>
              </dl>

              <div className="employee-credentials-password">
                <label htmlFor="employee-temporary-password">
                  Temporary password
                </label>
                <div className="employee-credentials-password-control">
                  <input
                    autoComplete="off"
                    id="employee-temporary-password"
                    onFocus={(event) => event.currentTarget.select()}
                    readOnly
                    spellCheck={false}
                    type="text"
                    value={createdEmployeeCredentials.temporaryPassword}
                  />
                  <button
                    className="employee-credentials-copy"
                    disabled={isCopyingPassword}
                    onClick={() => void copyTemporaryPassword()}
                    type="button"
                  >
                    {isCopyingPassword
                      ? "Copying..."
                      : passwordCopyFeedback === "copied"
                        ? "Copied!"
                        : "Copy password"}
                  </button>
                </div>
                {passwordCopyFeedback && (
                  <p
                    aria-live="polite"
                    className={`employee-credentials-copy-feedback is-${passwordCopyFeedback}`}
                    role={passwordCopyFeedback === "failed" ? "alert" : "status"}
                  >
                    {passwordCopyFeedback === "copied"
                      ? "Temporary password copied."
                      : "Couldn't copy automatically. Select and copy the password above."}
                  </p>
                )}
              </div>

              <p
                className="employee-credentials-warning"
                id="employee-credentials-warning"
              >
                This password is shown only once. Copy and share it securely.
              </p>

              <footer className="employee-credentials-actions">
                <button
                  className="employees-add-button"
                  onClick={closeTemporaryPasswordDialog}
                  type="button"
                >
                  Done
                </button>
              </footer>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

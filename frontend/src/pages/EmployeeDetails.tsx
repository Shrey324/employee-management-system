import axios from "axios";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import "./EmployeeDetails.css";

type EmployeeStatus = "ONBOARDING" | "ACTIVE" | "NOTICE_PERIOD" | "EXITED";

interface EmployeeDetailsRecord {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  personalEmail: string | null;
  phone: string | null;
  address: string | null;
  designation: string;
  hireDate: string;
  employmentEndDate: string | null;
  status: EmployeeStatus;
  department: {
    id: string;
    name: string;
    code: string;
  } | null;
  manager: {
    id: string;
    employeeNumber: string;
    firstName: string;
    lastName: string;
    designation: string;
  } | null;
}

interface EmployeeResponse {
  data: EmployeeDetailsRecord;
}

interface EmployeeApiError {
  error?: unknown;
  details?: unknown;
}

interface EmployeeEditValues {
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
}

interface EmployeeUpdatePayload {
  employeeNumber?: string;
  firstName?: string;
  lastName?: string;
  workEmail?: string;
  personalEmail?: string;
  phone?: string;
  address?: string;
  designation?: string;
  departmentId?: string;
  managerId?: string;
  hireDate?: string;
  employmentEndDate?: string;
}

type EmployeeEditFieldName = keyof EmployeeEditValues;

interface EmployeeEditFieldProps {
  id: EmployeeEditFieldName;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: "text" | "email" | "date";
  maxLength?: number;
  hint?: string;
  error?: string;
  autoComplete?: string;
}

const employeeStatuses: Array<{ value: EmployeeStatus; label: string }> = [
  { value: "ONBOARDING", label: "Onboarding" },
  { value: "ACTIVE", label: "Active" },
  { value: "NOTICE_PERIOD", label: "Notice period" },
  { value: "EXITED", label: "Exited" },
];

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function toDateInput(value: string | null): string {
  return value ? value.slice(0, 10) : "";
}

function formatDate(value: string | null): string {
  if (!value) return "Not provided";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(year, month - 1, day));
}

function formatStatus(status: EmployeeStatus): string {
  return employeeStatuses.find((option) => option.value === status)?.label ?? status;
}

function getEditValues(employee: EmployeeDetailsRecord): EmployeeEditValues {
  return {
    employeeNumber: employee.employeeNumber,
    firstName: employee.firstName,
    lastName: employee.lastName,
    workEmail: employee.workEmail,
    personalEmail: employee.personalEmail ?? "",
    phone: employee.phone ?? "",
    address: employee.address ?? "",
    designation: employee.designation,
    departmentId: employee.department?.id ?? "",
    managerId: employee.manager?.id ?? "",
    hireDate: toDateInput(employee.hireDate),
    employmentEndDate: toDateInput(employee.employmentEndDate),
  };
}

function validateEditValues(
  employee: EmployeeDetailsRecord,
  values: EmployeeEditValues,
): Partial<Record<keyof EmployeeEditValues, string>> {
  const errors: Partial<Record<keyof EmployeeEditValues, string>> = {};
  const requiredTextFields: Array<{
    field: "employeeNumber" | "firstName" | "lastName" | "designation";
    label: string;
    maxLength: number;
  }> = [
    { field: "employeeNumber", label: "Employee number", maxLength: 50 },
    { field: "firstName", label: "First name", maxLength: 100 },
    { field: "lastName", label: "Last name", maxLength: 100 },
    { field: "designation", label: "Designation", maxLength: 100 },
  ];

  for (const { field, label, maxLength } of requiredTextFields) {
    const value = values[field].trim();
    if (!value) {
      errors[field] = `${label} is required.`;
    } else if (value.length > maxLength) {
      errors[field] = `${label} must be ${maxLength} characters or fewer.`;
    }
  }

  const workEmail = values.workEmail.trim();
  if (!workEmail) {
    errors.workEmail = "Work email is required.";
  } else if (workEmail.length > 254 || !emailPattern.test(workEmail)) {
    errors.workEmail = "Enter a valid work email address.";
  }

  const personalEmail = values.personalEmail.trim();
  if (employee.personalEmail && !personalEmail) {
    errors.personalEmail = "The current API does not support clearing this field.";
  } else if (
    personalEmail &&
    (personalEmail.length > 254 || !emailPattern.test(personalEmail))
  ) {
    errors.personalEmail = "Enter a valid personal email address.";
  }

  if (employee.phone && !values.phone.trim()) {
    errors.phone = "The current API does not support clearing this field.";
  } else if (values.phone.trim().length > 32) {
    errors.phone = "Phone must be 32 characters or fewer.";
  } else if (values.phone.length > 0 && !values.phone.trim()) {
    errors.phone = "Phone cannot contain only spaces.";
  }

  if (employee.address && !values.address.trim()) {
    errors.address = "The current API does not support clearing this field.";
  } else if (values.address.trim().length > 500) {
    errors.address = "Address must be 500 characters or fewer.";
  } else if (values.address.length > 0 && !values.address.trim()) {
    errors.address = "Address cannot contain only spaces.";
  }

  const originalDepartmentId = employee.department?.id ?? "";
  if (originalDepartmentId && !values.departmentId.trim()) {
    errors.departmentId = "The current API does not support clearing this field.";
  } else if (values.departmentId.trim() && !uuidPattern.test(values.departmentId.trim())) {
    errors.departmentId = "Enter a valid department UUID.";
  }

  const originalManagerId = employee.manager?.id ?? "";
  if (originalManagerId && !values.managerId.trim()) {
    errors.managerId = "The current API does not support clearing this field.";
  } else if (values.managerId.trim() && !uuidPattern.test(values.managerId.trim())) {
    errors.managerId = "Enter a valid manager UUID.";
  }

  if (!values.hireDate) {
    errors.hireDate = "Hire date is required.";
  }

  if (employee.employmentEndDate && !values.employmentEndDate) {
    errors.employmentEndDate = "The current API does not support clearing this field.";
  } else if (
    values.employmentEndDate &&
    !/^\d{4}-\d{2}-\d{2}$/.test(values.employmentEndDate)
  ) {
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

function isEmployeeEditField(field: string): field is keyof EmployeeEditValues {
  return Object.prototype.hasOwnProperty.call(
    {
      employeeNumber: true,
      firstName: true,
      lastName: true,
      workEmail: true,
      personalEmail: true,
      phone: true,
      address: true,
      designation: true,
      departmentId: true,
      managerId: true,
      hireDate: true,
      employmentEndDate: true,
    },
    field,
  );
}

function readUpdateError(error: unknown): {
  message: string;
  fieldErrors: Partial<Record<keyof EmployeeEditValues, string>>;
} {
  const fieldErrors: Partial<Record<keyof EmployeeEditValues, string>> = {};

  if (axios.isAxiosError<EmployeeApiError>(error)) {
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
          isEmployeeEditField(detail.field)
        ) {
          fieldErrors[detail.field] = fieldErrors[detail.field]
            ? `${fieldErrors[detail.field]} ${detail.message}`
            : detail.message;
        }
      }
    }

    if (typeof response?.error === "string" && response.error.trim()) {
      return { message: response.error, fieldErrors };
    }
  }

  return {
    message: "We couldn't save the employee changes. Check the details and try again.",
    fieldErrors,
  };
}

function getRequestErrorMessage(error: unknown): string {
  if (axios.isAxiosError<EmployeeApiError>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }
  }

  return "We couldn't load this employee. Check your connection and try again.";
}

function getStatusUpdateErrorMessage(error: unknown): string {
  if (axios.isAxiosError<EmployeeApiError>(error)) {
    const response = error.response?.data;
    const backendError = response?.error;
    const details: string[] = Array.isArray(response?.details)
      ? response.details.flatMap((detail: unknown) => {
          if (
            typeof detail === "object" &&
            detail !== null &&
            "message" in detail &&
            typeof detail.message === "string" &&
            detail.message.trim()
          ) {
            return [detail.message];
          }
          return [];
        })
      : [];

    if (typeof backendError === "string" && backendError.trim()) {
      return details.length > 0
        ? `${backendError}: ${details.join(" ")}`
        : backendError;
    }
    if (details.length > 0) {
      return details.join(" ");
    }
  }

  return "We couldn't update this employee's status. Please try again.";
}

function isEmployeeStatus(value: string): value is EmployeeStatus {
  return employeeStatuses.some((option) => option.value === value);
}

function EmployeeEditField({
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
}: EmployeeEditFieldProps) {
  const errorId = `${id}-edit-error`;
  const hintId = `${id}-edit-hint`;

  return (
    <div className="employee-details-edit-field">
      <label htmlFor={`employee-edit-${id}`}>
        <span>{label}</span>
        <span className={required ? "employee-details-required" : "employee-details-optional"}>
          {required ? "Required" : "Optional"}
        </span>
      </label>
      <input
        aria-describedby={[hint ? hintId : null, error ? errorId : null]
          .filter(Boolean)
          .join(" ") || undefined}
        aria-invalid={Boolean(error)}
        autoComplete={autoComplete}
        id={`employee-edit-${id}`}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        type={type}
        value={value}
      />
      {hint && (
        <small className="employee-details-field-hint" id={hintId}>
          {hint}
        </small>
      )}
      {error && (
        <small className="employee-details-field-error" id={errorId}>
          {error}
        </small>
      )}
    </div>
  );
}

export default function EmployeeDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const [employee, setEmployee] = useState<EmployeeDetailsRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [editValues, setEditValues] = useState<EmployeeEditValues | null>(null);
  const [editErrors, setEditErrors] = useState<
    Partial<Record<keyof EmployeeEditValues, string>>
  >({});
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<EmployeeStatus | "">("");
  const [isStatusUpdating, setIsStatusUpdating] = useState(false);
  const [isStatusConfirmationOpen, setIsStatusConfirmationOpen] = useState(false);
  const [statusUpdateError, setStatusUpdateError] = useState<string | null>(null);
  const [statusSuccessMessage, setStatusSuccessMessage] = useState<string | null>(null);
  const statusUpdateInFlight = useRef(false);

  const canEdit = user?.role === "ADMIN" || user?.role === "HR";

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
      .get<EmployeeResponse>(`/employees/${encodeURIComponent(id)}`)
      .then(({ data }) => {
        if (active) {
          setEmployee(data.data);
          setSelectedStatus(data.data.status);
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
          setLoadError(getRequestErrorMessage(requestError));
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, retryCount]);

  function handleEditFieldChange<K extends keyof EmployeeEditValues>(
    field: K,
    value: EmployeeEditValues[K],
  ): void {
    setEditValues((current) => (current ? { ...current, [field]: value } : current));
    setEditErrors((current) => ({ ...current, [field]: undefined }));
    setUpdateError(null);
  }

  function startEditing(): void {
    if (!employee || !canEdit) return;
    setEditValues(getEditValues(employee));
    setEditErrors({});
    setUpdateError(null);
    setSuccessMessage(null);
    setIsEditing(true);
  }

  function buildUpdatePayload(values: EmployeeEditValues): EmployeeUpdatePayload {
    if (!employee) return {};
    const payload: EmployeeUpdatePayload = {};
    if (values.employeeNumber.trim() !== employee.employeeNumber) {
      payload.employeeNumber = values.employeeNumber.trim();
    }
    if (values.firstName.trim() !== employee.firstName) {
      payload.firstName = values.firstName.trim();
    }
    if (values.lastName.trim() !== employee.lastName) {
      payload.lastName = values.lastName.trim();
    }
    if (values.workEmail.trim().toLowerCase() !== employee.workEmail.toLowerCase()) {
      payload.workEmail = values.workEmail.trim();
    }
    if (values.personalEmail.trim() !== (employee.personalEmail ?? "")) {
      payload.personalEmail = values.personalEmail.trim();
    }
    if (values.phone.trim() !== (employee.phone ?? "")) {
      payload.phone = values.phone.trim();
    }
    if (values.address.trim() !== (employee.address ?? "")) {
      payload.address = values.address.trim();
    }
    if (values.designation.trim() !== employee.designation) {
      payload.designation = values.designation.trim();
    }
    if (values.departmentId.trim() !== (employee.department?.id ?? "")) {
      payload.departmentId = values.departmentId.trim();
    }
    if (values.managerId.trim() !== (employee.manager?.id ?? "")) {
      payload.managerId = values.managerId.trim();
    }
    if (values.hireDate !== toDateInput(employee.hireDate)) {
      payload.hireDate = values.hireDate;
    }
    if (values.employmentEndDate !== toDateInput(employee.employmentEndDate)) {
      payload.employmentEndDate = values.employmentEndDate;
    }
    return payload;
  }

  async function handleUpdateEmployee(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!employee || !editValues || !canEdit || isUpdating) return;

    const validationErrors = validateEditValues(employee, editValues);
    setEditErrors(validationErrors);
    setUpdateError(null);
    if (Object.keys(validationErrors).length > 0) return;

    const payload = buildUpdatePayload(editValues);
    if (Object.keys(payload).length === 0) {
      setUpdateError("Make at least one change before saving.");
      return;
    }

    setIsUpdating(true);
    try {
      const { data } = await api.patch<EmployeeResponse>(
        `/employees/${encodeURIComponent(employee.id)}`,
        payload,
      );
      setEmployee(data.data);
      setIsEditing(false);
      setEditValues(null);
      setSuccessMessage("Employee details were updated successfully.");
    } catch (requestError: unknown) {
      const updateFailure = readUpdateError(requestError);
      setUpdateError(updateFailure.message);
      setEditErrors(updateFailure.fieldErrors);
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleStatusUpdate(): Promise<void> {
    if (
      !employee ||
      !canEdit ||
      !selectedStatus ||
      selectedStatus === employee.status ||
      statusUpdateInFlight.current
    ) {
      return;
    }

    statusUpdateInFlight.current = true;
    setIsStatusUpdating(true);
    setStatusUpdateError(null);
    try {
      const { data } = await api.patch<EmployeeResponse>(
        `/employees/${encodeURIComponent(employee.id)}/status`,
        { status: selectedStatus },
      );
      setEmployee(data.data);
      setSelectedStatus(data.data.status);
      setStatusSuccessMessage(
        `Employee status updated to ${formatStatus(data.data.status)}.`,
      );
      setIsStatusConfirmationOpen(false);
    } catch (requestError: unknown) {
      setStatusUpdateError(getStatusUpdateErrorMessage(requestError));
      setIsStatusConfirmationOpen(false);
    } finally {
      statusUpdateInFlight.current = false;
      setIsStatusUpdating(false);
    }
  }

  function renderEditField(
    field: EmployeeEditFieldName,
    label: string,
    options: Omit<EmployeeEditFieldProps, "id" | "label" | "value" | "onChange" | "error"> = {},
  ) {
    if (!editValues) return null;
    return (
      <EmployeeEditField
        {...options}
        error={editErrors[field]}
        id={field}
        label={label}
        onChange={(value) => handleEditFieldChange(field, value)}
        value={editValues[field]}
      />
    );
  }

  if (isLoading) {
    return (
      <section aria-live="polite" className="employee-details-state">
        <span aria-hidden="true" className="employee-details-spinner" />
        Loading employee details...
      </section>
    );
  }

  if (isNotFound) {
    return (
      <section className="employee-details-state">
        <h2>Employee not found</h2>
        <p>This employee record may have been removed or the link may be incorrect.</p>
        <div className="employee-details-state-actions">
          <button onClick={() => setRetryCount((count) => count + 1)} type="button">
            Retry
          </button>
          <Link to="/employees">Back to directory</Link>
        </div>
      </section>
    );
  }

  if (loadError || !employee) {
    return (
      <section className="employee-details-state" role="alert">
        <h2>Unable to load employee</h2>
        <p>{loadError ?? "The employee details are unavailable."}</p>
        <div className="employee-details-state-actions">
          <button onClick={() => setRetryCount((count) => count + 1)} type="button">
            Retry
          </button>
          <Link to="/employees">Back to directory</Link>
        </div>
      </section>
    );
  }

  const fullName = `${employee.firstName} ${employee.lastName}`;

  return (
    <section className="employee-details-page">
      <Link className="employee-details-back" to="/employees">
        <span aria-hidden="true">←</span> Employee directory
      </Link>

      {successMessage && (
        <div className="employee-details-success" role="status">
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

      <header className="employee-details-heading">
        <div>
          <span className="employee-details-eyebrow">EMPLOYEE RECORD</span>
          <h2>{fullName}</h2>
          <p>
            {employee.employeeNumber} <span aria-hidden="true">·</span>{" "}
            {employee.designation}
          </p>
        </div>
        <div className="employee-details-heading-actions">
          <span
            className={`employee-status-badge employee-status-${employee.status.toLowerCase().replace("_", "-")}`}
          >
            {formatStatus(employee.status)}
          </span>
          {canEdit && !isEditing && (
            <button
              className="employee-details-edit-button"
              onClick={startEditing}
              type="button"
            >
              Edit employee
            </button>
          )}
        </div>
      </header>

      {canEdit && !isEditing && (
        <section
          aria-labelledby="employee-status-management-title"
          className="employee-status-management"
        >
          <div className="employee-status-management-copy">
            <span className="employee-details-eyebrow">EMPLOYMENT</span>
            <h3 id="employee-status-management-title">Manage status</h3>
            <p>
              Current status: <strong>{formatStatus(employee.status)}</strong>
            </p>
          </div>
          <div className="employee-status-management-controls">
            <label htmlFor="employee-status-select">New status</label>
            <select
              id="employee-status-select"
              onChange={(event) => {
                const value = event.target.value;
                setSelectedStatus(isEmployeeStatus(value) ? value : "");
                setStatusUpdateError(null);
                setStatusSuccessMessage(null);
              }}
              value={selectedStatus}
            >
              <option value="">Select a status</option>
              {employeeStatuses.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              className="employee-details-edit-button"
              disabled={
                isStatusUpdating ||
                !selectedStatus ||
                selectedStatus === employee.status
              }
              onClick={() => setIsStatusConfirmationOpen(true)}
              type="button"
            >
              Change status
            </button>
          </div>
          {statusUpdateError && (
            <p className="employee-status-management-error" role="alert">
              {statusUpdateError}
            </p>
          )}
          {statusSuccessMessage && (
            <p className="employee-status-management-success" role="status">
              {statusSuccessMessage}
            </p>
          )}
        </section>
      )}

      {isEditing && editValues ? (
        <section aria-labelledby="employee-edit-title" className="employee-details-card">
          <div className="employee-details-card-heading">
            <div>
              <h3 id="employee-edit-title">Edit employee</h3>
              <p>Update the employee fields supported by this system.</p>
            </div>
          </div>
          <form className="employee-details-edit-form" onSubmit={handleUpdateEmployee} noValidate>
            <div className="employee-details-edit-grid">
              {renderEditField("employeeNumber", "Employee number", {
                required: true,
                maxLength: 50,
              })}
              {renderEditField("firstName", "First name", {
                required: true,
                maxLength: 100,
                autoComplete: "given-name",
              })}
              {renderEditField("lastName", "Last name", {
                required: true,
                maxLength: 100,
                autoComplete: "family-name",
              })}
              {renderEditField("workEmail", "Work email", {
                required: true,
                type: "email",
                maxLength: 254,
                autoComplete: "work email",
              })}
              {renderEditField("personalEmail", "Personal email", {
                type: "email",
                maxLength: 254,
                autoComplete: "email",
                hint: "Optional. The current API cannot clear a saved value.",
              })}
              {renderEditField("phone", "Phone", {
                maxLength: 32,
                autoComplete: "tel",
                hint: "Optional. The current API cannot clear a saved value.",
              })}
              {renderEditField("designation", "Designation", {
                required: true,
                maxLength: 100,
              })}
              {renderEditField("hireDate", "Hire date", {
                required: true,
                type: "date",
              })}
              {renderEditField("employmentEndDate", "Employment end date", {
                type: "date",
                hint: "Optional. The current API cannot clear a saved value.",
              })}
              {renderEditField("departmentId", "Department ID", {
                hint: "Optional UUID. Existing assignments cannot be cleared here.",
              })}
              {renderEditField("managerId", "Manager ID", {
                hint: "Optional UUID. Existing assignments cannot be cleared here.",
              })}
              {renderEditField("address", "Address", {
                maxLength: 500,
                hint: "Optional. The current API cannot clear a saved value.",
              })}
            </div>

            {updateError && (
              <div className="employee-details-update-error" role="alert">
                {updateError}
              </div>
            )}

            <div className="employee-details-form-actions">
              <button
                className="employee-details-cancel-button"
                disabled={isUpdating}
                onClick={() => {
                  setIsEditing(false);
                  setEditValues(null);
                  setEditErrors({});
                  setUpdateError(null);
                }}
                type="button"
              >
                Cancel
              </button>
              <button
                className="employee-details-edit-button"
                disabled={isUpdating}
                type="submit"
              >
                {isUpdating ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </section>
      ) : (
        <section aria-label="Employee information" className="employee-details-card">
          <div className="employee-details-card-heading">
            <div>
              <h3>Employee information</h3>
              <p>Personal and employment details for this employee.</p>
            </div>
          </div>

          <dl className="employee-details-grid">
            <div>
              <dt>Employee number</dt>
              <dd>{employee.employeeNumber}</dd>
            </div>
            <div>
              <dt>Full name</dt>
              <dd>{fullName}</dd>
            </div>
            <div>
              <dt>Work email</dt>
              <dd>
                <a href={`mailto:${employee.workEmail}`}>{employee.workEmail}</a>
              </dd>
            </div>
            <div>
              <dt>Personal email</dt>
              <dd>{employee.personalEmail || "Not provided"}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{employee.phone || "Not provided"}</dd>
            </div>
            <div>
              <dt>Designation</dt>
              <dd>{employee.designation}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{employee.department?.name ?? "Unassigned"}</dd>
            </div>
            <div>
              <dt>Manager</dt>
              <dd>
                {employee.manager
                  ? `${employee.manager.firstName} ${employee.manager.lastName} (${employee.manager.employeeNumber})`
                  : "Not assigned"}
              </dd>
            </div>
            <div>
              <dt>Hire date</dt>
              <dd>{formatDate(employee.hireDate)}</dd>
            </div>
            <div>
              <dt>Employment end date</dt>
              <dd>{formatDate(employee.employmentEndDate)}</dd>
            </div>
            <div>
              <dt>Employment status</dt>
              <dd>
                <span
                  className={`employee-status-badge employee-status-${employee.status.toLowerCase().replace("_", "-")}`}
                >
                  {formatStatus(employee.status)}
                </span>
              </dd>
            </div>
            <div className="employee-details-address">
              <dt>Address</dt>
              <dd>{employee.address || "Not provided"}</dd>
            </div>
          </dl>
        </section>
      )}

      {isStatusConfirmationOpen && selectedStatus && (
        <div className="employee-status-confirmation-backdrop">
          <section
            aria-labelledby="employee-status-confirmation-title"
            aria-modal="true"
            className="employee-status-confirmation"
            role="dialog"
          >
            <h3 id="employee-status-confirmation-title">Confirm status change</h3>
            <p>
              Change {fullName}'s status from <strong>{formatStatus(employee.status)}</strong>{" "}
              to <strong>{formatStatus(selectedStatus)}</strong>?
            </p>
            <div className="employee-status-confirmation-actions">
              <button
                className="employee-details-cancel-button"
                disabled={isStatusUpdating}
                onClick={() => setIsStatusConfirmationOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="employee-details-edit-button"
                disabled={isStatusUpdating}
                onClick={() => void handleStatusUpdate()}
                type="button"
              >
                {isStatusUpdating ? "Updating status..." : "Confirm change"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

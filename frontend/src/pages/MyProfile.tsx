import axios from "axios";
import { useEffect, useState, type FormEvent } from "react";
import api from "../api/axios";
import "./MyProfile.css";

type EmployeeStatus = "ONBOARDING" | "ACTIVE" | "NOTICE_PERIOD" | "EXITED";
type ProfileField = "phone" | "address";

interface EmployeeProfile {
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

interface EmployeeProfileResponse {
  data: EmployeeProfile;
}

interface ApiErrorResponse {
  error?: unknown;
  details?: unknown;
}

interface ProfileEditValues {
  phone: string;
  address: string;
}

interface ProfileUpdatePayload {
  phone?: string | null;
  address?: string | null;
}

interface ValidationIssue {
  field?: unknown;
  message?: unknown;
}

const employeeStatusLabels: Record<EmployeeStatus, string> = {
  ONBOARDING: "Onboarding",
  ACTIVE: "Active",
  NOTICE_PERIOD: "Notice period",
  EXITED: "Exited",
};

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (!axios.isAxiosError<ApiErrorResponse>(error)) return fallback;

  const status = error.response?.status;
  if (status === 401) return "Your session has expired. Sign in again to continue.";
  if (status === 403) return "You do not have permission to update this profile.";
  if (status === 404) return "Your employee profile could not be found.";

  const responseData = error.response?.data;
  const details = Array.isArray(responseData?.details)
    ? responseData.details
        .map((issue) => {
          if (
            typeof issue === "object" &&
            issue !== null &&
            "message" in issue &&
            typeof (issue as ValidationIssue).message === "string"
          ) {
            return (issue as ValidationIssue).message as string;
          }
          return null;
        })
        .filter((message): message is string => message !== null)
    : [];
  if (details.length > 0) return details.join(" ");

  const backendError = responseData?.error;
  if (typeof backendError === "string" && backendError.trim()) return backendError;
  return fallback;
}

function formatDate(value: string): string {
  const datePart = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (match) {
    const [, year, month, day] = match;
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

function toEditValues(profile: EmployeeProfile): ProfileEditValues {
  return {
    phone: profile.phone ?? "",
    address: profile.address ?? "",
  };
}

function buildUpdatePayload(
  profile: EmployeeProfile,
  values: ProfileEditValues,
): ProfileUpdatePayload {
  const payload: ProfileUpdatePayload = {};
  const phone = values.phone === "" ? null : values.phone;
  const currentPhone = profile.phone ?? null;
  if (phone !== currentPhone) payload.phone = phone;

  const address = values.address.trim() || null;
  const currentAddress = profile.address?.trim() || null;
  if (address !== currentAddress) payload.address = address;

  return payload;
}

export default function MyProfile() {
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [editValues, setEditValues] = useState<ProfileEditValues | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ProfileField, string>>>({});
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);

    void api
      .get<EmployeeProfileResponse>("/employees/me")
      .then(({ data }) => {
        if (active) {
          setProfile(data.data);
          setEditValues(toEditValues(data.data));
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setLoadError(
            getApiErrorMessage(
              requestError,
              "We couldn't load your profile. Check your connection and try again.",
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
  }, [retryCount]);

  function startEditing(): void {
    if (!profile || isUpdating) return;
    setEditValues(toEditValues(profile));
    setFieldErrors({});
    setUpdateError(null);
    setRefreshError(null);
    setSuccessMessage(null);
    setIsEditing(true);
  }

  function cancelEditing(): void {
    if (profile) setEditValues(toEditValues(profile));
    setFieldErrors({});
    setUpdateError(null);
    setIsEditing(false);
  }

  function handleFieldChange(field: ProfileField, value: string): void {
    setEditValues((current) => (current ? { ...current, [field]: value } : current));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setUpdateError(null);
    setSuccessMessage(null);
  }

  async function handleSaveChanges(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!profile || !editValues || !isEditing || isUpdating) return;

    const errors: Partial<Record<ProfileField, string>> = {};
    if (editValues.phone !== "" && !/^\d{10}$/.test(editValues.phone)) {
      errors.phone = "Mobile number must be exactly 10 digits.";
    }
    if (editValues.address.trim().length > 500) {
      errors.address = "Address must be 500 characters or fewer.";
    }
    setFieldErrors(errors);
    setUpdateError(null);
    if (Object.keys(errors).length > 0) return;

    const payload = buildUpdatePayload(profile, editValues);
    if (Object.keys(payload).length === 0) {
      setUpdateError("Make at least one change before saving.");
      return;
    }

    setIsUpdating(true);
    setRefreshError(null);
    try {
      const { data: updatedResponse } = await api.patch<EmployeeProfileResponse>(
        "/employees/me",
        payload,
      );
      setProfile(updatedResponse.data);
      setEditValues(toEditValues(updatedResponse.data));
      setIsEditing(false);
      setSuccessMessage("Your profile was updated successfully.");

      try {
        const { data: refreshedResponse } =
          await api.get<EmployeeProfileResponse>("/employees/me");
        setProfile(refreshedResponse.data);
        setEditValues(toEditValues(refreshedResponse.data));
      } catch (requestError: unknown) {
        setRefreshError(
          getApiErrorMessage(
            requestError,
            "Your changes were saved, but your profile could not be refreshed.",
          ),
        );
      }
    } catch (requestError: unknown) {
      setUpdateError(
        getApiErrorMessage(
          requestError,
          "We couldn't save your changes. Check your connection and try again.",
        ),
      );
    } finally {
      setIsUpdating(false);
    }
  }

  if (isLoading) {
    return (
      <section aria-live="polite" className="my-profile-state">
        <span aria-hidden="true" className="my-profile-spinner" />
        Loading your profile...
      </section>
    );
  }

  if (loadError || !profile) {
    return (
      <section className="my-profile-state" role="alert">
        <h2>Unable to load your profile</h2>
        <p>{loadError ?? "Your profile is unavailable."}</p>
        <button onClick={() => setRetryCount((count) => count + 1)} type="button">
          Retry
        </button>
      </section>
    );
  }

  const fullName = `${profile.firstName} ${profile.lastName}`;
  const hasChanges =
    editValues !== null && Object.keys(buildUpdatePayload(profile, editValues)).length > 0;

  return (
    <section className="my-profile-page">
      {successMessage && (
        <div className="my-profile-success" role="status">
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

      {refreshError && (
        <div className="my-profile-refresh-error" role="status">
          {refreshError}
          <button
            onClick={() => {
              setRefreshError(null);
              setRetryCount((count) => count + 1);
            }}
            type="button"
          >
            Retry refresh
          </button>
        </div>
      )}

      <header className="my-profile-heading">
        <div>
          <span className="my-profile-eyebrow">EMPLOYEE SELF-SERVICE</span>
          <h2>My Profile</h2>
          <p>Review your employee information and update your contact details.</p>
        </div>
        {!isEditing && (
          <button className="my-profile-edit-button" onClick={startEditing} type="button">
            Edit Profile
          </button>
        )}
      </header>

      <section aria-label="My employee information" className="my-profile-card">
        <header className="my-profile-card-heading">
          <div>
            <h3>{fullName}</h3>
            <p>{profile.employeeNumber} · {profile.designation}</p>
          </div>
          <span
            className={`my-profile-status my-profile-status-${profile.status
              .toLowerCase()
              .replace("_", "-")}`}
          >
            {employeeStatusLabels[profile.status]}
          </span>
        </header>

        <form className="my-profile-form" onSubmit={handleSaveChanges} noValidate>
          <dl className="my-profile-grid">
            <div>
              <dt>Employee number</dt>
              <dd>{profile.employeeNumber}</dd>
            </div>
            <div>
              <dt>First name</dt>
              <dd>{profile.firstName}</dd>
            </div>
            <div>
              <dt>Last name</dt>
              <dd>{profile.lastName}</dd>
            </div>
            <div>
              <dt>Work email</dt>
              <dd>
                <a href={`mailto:${profile.workEmail}`}>{profile.workEmail}</a>
              </dd>
            </div>
            <div>
              <dt>Personal email</dt>
              <dd>{profile.personalEmail || "Not provided"}</dd>
            </div>
            <div>
              <dt>Designation</dt>
              <dd>{profile.designation}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{profile.department?.name ?? "Unassigned"}</dd>
            </div>
            <div>
              <dt>Hire date</dt>
              <dd>{formatDate(profile.hireDate)}</dd>
            </div>
            <div>
              <dt>Employment status</dt>
              <dd>
                <span
                  className={`my-profile-status my-profile-status-${profile.status
                    .toLowerCase()
                    .replace("_", "-")}`}
                >
                  {employeeStatusLabels[profile.status]}
                </span>
              </dd>
            </div>
            <div>
              <dt>Manager</dt>
              <dd>
                {profile.manager
                  ? `${profile.manager.firstName} ${profile.manager.lastName} (${profile.manager.employeeNumber})`
                  : "Not assigned"}
              </dd>
            </div>
            {isEditing && editValues ? (
              <>
                <div className="my-profile-edit-field">
                  <dt>
                    <label htmlFor="my-profile-phone">Phone</label>
                  </dt>
                  <dd>
                    <input
                      aria-invalid={Boolean(fieldErrors.phone)}
                      autoComplete="tel"
                      id="my-profile-phone"
                      inputMode="numeric"
                      maxLength={10}
                      onChange={(event) => handleFieldChange("phone", event.target.value)}
                      type="tel"
                      value={editValues.phone}
                    />
                    {fieldErrors.phone && (
                      <span className="my-profile-field-error" role="alert">
                        {fieldErrors.phone}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="my-profile-edit-field my-profile-address">
                  <dt>
                    <label htmlFor="my-profile-address">Address</label>
                  </dt>
                  <dd>
                    <textarea
                      aria-invalid={Boolean(fieldErrors.address)}
                      autoComplete="street-address"
                      id="my-profile-address"
                      maxLength={500}
                      onChange={(event) => handleFieldChange("address", event.target.value)}
                      rows={3}
                      value={editValues.address}
                    />
                    {fieldErrors.address && (
                      <span className="my-profile-field-error" role="alert">
                        {fieldErrors.address}
                      </span>
                    )}
                  </dd>
                </div>
              </>
            ) : (
              <>
                <div>
                  <dt>Phone</dt>
                  <dd>{profile.phone || "Not provided"}</dd>
                </div>
                <div className="my-profile-address">
                  <dt>Address</dt>
                  <dd>{profile.address || "Not provided"}</dd>
                </div>
              </>
            )}
          </dl>

          {isEditing && (
            <>
              {updateError && (
                <p className="my-profile-update-error" role="alert">
                  {updateError}
                </p>
              )}
              <div className="my-profile-form-actions">
                <button
                  className="my-profile-cancel-button"
                  disabled={isUpdating}
                  onClick={cancelEditing}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="my-profile-save-button"
                  disabled={isUpdating || !hasChanges}
                  type="submit"
                >
                  {isUpdating ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </>
          )}
        </form>
      </section>
    </section>
  );
}

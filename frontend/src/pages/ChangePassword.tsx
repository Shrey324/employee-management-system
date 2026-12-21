import axios from "axios";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import "./ChangePassword.css";

interface ApiErrorResponse {
  error?: unknown;
}

type PasswordFieldName = "currentPassword" | "newPassword" | "confirmPassword";

interface PasswordFieldProps {
  id: PasswordFieldName;
  label: string;
  value: string;
  error?: string;
  autoComplete: "current-password" | "new-password";
  isVisible: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
  onToggleVisibility: () => void;
}

function PasswordField({
  id,
  label,
  value,
  error,
  autoComplete,
  isVisible,
  disabled,
  onChange,
  onToggleVisibility,
}: PasswordFieldProps) {
  const errorId = `${id}-error`;

  return (
    <div className="change-password-field">
      <label htmlFor={id}>{label}</label>
      <div className="change-password-input-wrap">
        <input
          aria-describedby={error ? errorId : undefined}
          aria-invalid={Boolean(error)}
          autoComplete={autoComplete}
          disabled={disabled}
          id={id}
          maxLength={128}
          onChange={(event) => onChange(event.target.value)}
          required
          type={isVisible ? "text" : "password"}
          value={value}
        />
        <button
          aria-label={isVisible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={isVisible}
          className="change-password-visibility"
          disabled={disabled}
          onClick={onToggleVisibility}
          type="button"
        >
          {isVisible ? "Hide" : "Show"}
        </button>
      </div>
      {error && (
        <p className="change-password-field-error" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const backendError = error.response?.data?.error;
    if (typeof backendError === "string" && backendError.trim()) {
      return backendError;
    }

    if (error.response?.status === 401) {
      return "The current password is incorrect. Check it and try again.";
    }
    if (error.response?.status === 409) {
      return "This account no longer requires a first-login password change.";
    }
  }

  return "We couldn't update your password. Check your connection and try again.";
}

export default function ChangePassword() {
  const navigate = useNavigate();
  const { completePasswordChange } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visibleFields, setVisibleFields] = useState<
    Record<PasswordFieldName, boolean>
  >({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<PasswordFieldName, string>>
  >({});
  const [requestError, setRequestError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!successMessage) return;

    const timeoutId = window.setTimeout(() => {
      completePasswordChange();
      navigate("/dashboard", { replace: true });
    }, 1000);

    return () => window.clearTimeout(timeoutId);
  }, [successMessage, completePasswordChange, navigate]);

  function updatePasswordField(
    field: PasswordFieldName,
    value: string,
  ): void {
    if (field === "currentPassword") setCurrentPassword(value);
    if (field === "newPassword") setNewPassword(value);
    if (field === "confirmPassword") setConfirmPassword(value);
    setFieldErrors((current) => ({
      ...current,
      [field]: undefined,
      ...(field === "currentPassword" || field === "newPassword"
        ? { newPassword: undefined }
        : {}),
      ...(field === "newPassword" || field === "confirmPassword"
        ? { confirmPassword: undefined }
        : {}),
    }));
    setRequestError(null);
  }

  function toggleFieldVisibility(field: PasswordFieldName): void {
    setVisibleFields((current) => ({
      ...current,
      [field]: !current[field],
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isSubmitting || successMessage) return;

    const validationErrors: Partial<Record<PasswordFieldName, string>> = {};
    if (!currentPassword) {
      validationErrors.currentPassword = "Enter your current password.";
    } else if (currentPassword.length > 128) {
      validationErrors.currentPassword = "Password must be 128 characters or fewer.";
    }

    if (!newPassword) {
      validationErrors.newPassword = "Enter a new password.";
    } else if (newPassword.length < 12) {
      validationErrors.newPassword = "Your new password must be at least 12 characters.";
    } else if (newPassword.length > 128) {
      validationErrors.newPassword = "Password must be 128 characters or fewer.";
    } else if (newPassword === currentPassword) {
      validationErrors.newPassword = "Your new password must differ from your current password.";
    }

    if (!confirmPassword) {
      validationErrors.confirmPassword = "Confirm your new password.";
    } else if (confirmPassword !== newPassword) {
      validationErrors.confirmPassword = "The passwords do not match.";
    }

    setFieldErrors(validationErrors);
    setRequestError(null);
    if (Object.keys(validationErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      await api.post("/auth/change-password", {
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMessage("Password changed successfully. Redirecting to your dashboard...");
    } catch (error: unknown) {
      setRequestError(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  const formDisabled = isSubmitting || successMessage !== null;

  return (
    <main className="change-password-page">
      <section
        aria-labelledby="change-password-title"
        className="change-password-card"
      >
        <header className="change-password-header">
          <div aria-hidden="true" className="change-password-brand-mark">
            E
          </div>
          <span className="change-password-eyebrow">ACCOUNT SECURITY</span>
          <h1 id="change-password-title">Choose a new password</h1>
          <p>
            For your security, update the temporary password before continuing
            to your workspace.
          </p>
        </header>

        {successMessage && (
          <p aria-live="polite" className="change-password-success" role="status">
            <span aria-hidden="true">✓</span>
            {successMessage}
          </p>
        )}

        <form className="change-password-form" onSubmit={handleSubmit} noValidate>
          <PasswordField
            autoComplete="current-password"
            disabled={formDisabled}
            error={fieldErrors.currentPassword}
            id="currentPassword"
            isVisible={visibleFields.currentPassword}
            label="Current / temporary password"
            onChange={(value) => updatePasswordField("currentPassword", value)}
            onToggleVisibility={() => toggleFieldVisibility("currentPassword")}
            value={currentPassword}
          />

          <PasswordField
            autoComplete="new-password"
            disabled={formDisabled}
            error={fieldErrors.newPassword}
            id="newPassword"
            isVisible={visibleFields.newPassword}
            label="New password"
            onChange={(value) => updatePasswordField("newPassword", value)}
            onToggleVisibility={() => toggleFieldVisibility("newPassword")}
            value={newPassword}
          />

          <PasswordField
            autoComplete="new-password"
            disabled={formDisabled}
            error={fieldErrors.confirmPassword}
            id="confirmPassword"
            isVisible={visibleFields.confirmPassword}
            label="Confirm new password"
            onChange={(value) => updatePasswordField("confirmPassword", value)}
            onToggleVisibility={() => toggleFieldVisibility("confirmPassword")}
            value={confirmPassword}
          />

          {requestError && (
            <p className="change-password-request-error" role="alert">
              {requestError}
            </p>
          )}

          <button
            className="change-password-submit"
            disabled={formDisabled}
            type="submit"
          >
            {isSubmitting ? "Updating password..." : "Update password"}
          </button>
        </form>

        <p className="change-password-security-note">
          You’ll use your new password the next time you sign in.
        </p>
      </section>
    </main>
  );
}

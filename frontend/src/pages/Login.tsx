import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./Login.css";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [loginError, setLoginError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setEmailError("");
    setPasswordError("");
    setLoginError("");

    const trimmedEmail = email.trim();
    let hasValidationError = false;

    if (!trimmedEmail) {
      setEmailError("Enter your work email.");
      hasValidationError = true;
    } else if (!emailPattern.test(trimmedEmail)) {
      setEmailError("Enter a valid email address.");
      hasValidationError = true;
    }

    if (!password) {
      setPasswordError("Enter your password.");
      hasValidationError = true;
    }

    if (hasValidationError) {
      return;
    }

    setIsSubmitting(true);
    try {
      const authenticatedUser = await login(trimmedEmail, password);
      navigate(
        authenticatedUser.mustChangePassword ? "/change-password" : "/dashboard",
        { replace: true },
      );
    } catch {
      setLoginError("We couldn't sign you in. Check your details and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="ems-login-page">
      <section className="login-shell" aria-label="Employee Management System sign in">
        <aside className="login-brand-panel">
          <div className="login-brand">
            <div className="login-brand-mark" aria-hidden="true">
              E
            </div>
            <div>
              <p className="login-brand-name">EMS</p>
              <p className="login-brand-subtitle">Employee Management System</p>
            </div>
          </div>

          <div className="login-brand-message">
            <span className="login-eyebrow">YOUR WORKSPACE</span>
            <h1>People first. Work, organized.</h1>
            <p>
              A secure place to manage your employee information and stay
              connected with your team.
            </p>
          </div>

          <p className="login-brand-footer">A simpler way to work together.</p>
          <div className="login-decoration login-decoration-one" aria-hidden="true" />
          <div className="login-decoration login-decoration-two" aria-hidden="true" />
        </aside>

        <div className="login-panel">
          <div className="login-form-heading">
            <span className="login-eyebrow">WELCOME BACK</span>
            <h2>Sign in to EMS</h2>
            <p>Enter your work credentials to continue.</p>
          </div>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <div className="login-field">
              <label htmlFor="login-email">Work email</label>
              <input
                autoComplete="username"
                aria-describedby={emailError ? "login-email-error" : undefined}
                aria-invalid={Boolean(emailError)}
                id="login-email"
                name="email"
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (emailError) setEmailError("");
                }}
                placeholder="name@company.com"
                type="email"
                value={email}
              />
              {emailError && (
                <p className="login-field-error" id="login-email-error">
                  {emailError}
                </p>
              )}
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Password</label>
              <div className="login-password-input">
                <input
                  autoComplete="current-password"
                  aria-describedby={passwordError ? "login-password-error" : undefined}
                  aria-invalid={Boolean(passwordError)}
                  id="login-password"
                  name="password"
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (passwordError) setPasswordError("");
                  }}
                  placeholder="Enter your password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
                <button
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="login-password-toggle"
                  onClick={() => setShowPassword((isVisible) => !isVisible)}
                  type="button"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              {passwordError && (
                <p className="login-field-error" id="login-password-error">
                  {passwordError}
                </p>
              )}
            </div>

            {loginError && (
              <p className="login-error-message" role="alert">
                {loginError}
              </p>
            )}

            <button
              className="login-submit"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="login-security-note">
            <span aria-hidden="true">●</span> Secure access for authorized
            employees
          </p>
        </div>
      </section>
    </main>
  );
}

export default Login;

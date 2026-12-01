import { useState } from "react";
import { AUTH_CONFIG } from "./authConfig";
import "./AuthPage.css";

function getPasswordStrength(password) {
  if (!password) return { level: 0, label: "" };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (password.length < 8) return { level: 1, label: "Too short (min. 8 characters)" };
  if (score <= 2) return { level: 2, label: "Fair password" };
  if (score === 3) return { level: 3, label: "Good password" };
  return { level: 4, label: "Strong password" };
}

function LogoMark() {
  return (
    <svg
      className="brand-logo-svg"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="currentColor" fillOpacity="0.16" />
      <path
        d="M10 24V17M16 24V12M22 24V15M26 11L21 15L16 12L10 17"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function EyeIcon({ open }) {
  if (open) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a21.8 21.8 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A10.8 10.8 0 0 1 12 4c6.5 0 10 8 10 8a21.8 21.8 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}

export default function AuthPage({
  mode,
  form,
  error,
  busy,
  onModeChange,
  onChange,
  onSubmit,
}) {
  const [showPassword, setShowPassword] = useState(false);
  const isRegister = mode === "register";
  const isSplit = AUTH_CONFIG.layout === "split";
  const strength = isRegister ? getPasswordStrength(form.password) : null;

  return (
    <div className={`auth-page ${isSplit ? "auth-page--split" : "auth-page--centered"}`}>
      {isSplit && (
        <aside className="auth-hero">
          <div className="auth-hero-glow" aria-hidden="true" />
          <div className="auth-hero-inner">
            <div className="brand-header">
              <LogoMark />
              <div>
                <div className="brand-name">{AUTH_CONFIG.appName}</div>
                <span className="brand-badge">{AUTH_CONFIG.badge}</span>
              </div>
            </div>

            <div className="hero-copy">
              <h1>{AUTH_CONFIG.heroTitle}</h1>
              <p>{AUTH_CONFIG.heroSubtitle}</p>
            </div>

            <ul className="hero-features">
              {AUTH_CONFIG.features.map((item) => (
                <li key={item.title} className="hero-feature">
                  <span className="hero-check" aria-hidden="true">
                    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4">
                      <path d="M5 10.5l3.2 3.2L15 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.description}</span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="hero-preview" aria-hidden="true">
              <div className="hero-preview-label">Class Snapshot</div>
              <div className="hero-preview-metrics">
                <div>
                  <span>Class Avg</span>
                  <strong>78.4%</strong>
                </div>
                <div>
                  <span>Top Grade</span>
                  <strong>Grade A</strong>
                </div>
                <div>
                  <span>Reports</span>
                  <strong>Instant</strong>
                </div>
              </div>
            </div>

            <footer className="hero-footer">{AUTH_CONFIG.footerNote}</footer>
          </div>
        </aside>
      )}

      <main className="auth-main">
        <div className="auth-panel">
          <div className="auth-mobile-brand">
            <LogoMark />
            <span>{AUTH_CONFIG.appName}</span>
          </div>

          <div className="auth-heading">
            <h2>{isRegister ? "Create your teacher account" : "Welcome back"}</h2>
            <p>
              {isRegister
                ? "Set up your workspace to manage marks, rankings, and learner reports."
                : "Sign in to access your classes, analytics, and saved reports."}
            </p>
          </div>

          <div className="auth-segmented" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              className={!isRegister ? "seg-btn active" : "seg-btn"}
              onClick={() => onModeChange("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              className={isRegister ? "seg-btn active" : "seg-btn"}
              onClick={() => onModeChange("register")}
            >
              Create account
            </button>
          </div>

          {error && (
            <div className="auth-alert" role="alert">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="10" cy="10" r="8" />
                <line x1="10" y1="6.5" x2="10" y2="10.5" strokeLinecap="round" />
                <circle cx="10" cy="13.5" r="0.7" fill="currentColor" stroke="none" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={onSubmit} className="auth-form-pro">
            {isRegister && (
              <div className="field">
                <label htmlFor="auth-name">Full name</label>
                <div className="input-wrap">
                  <span className="input-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4 20a8 8 0 0 1 16 0" strokeLinecap="round" />
                    </svg>
                  </span>
                  <input
                    id="auth-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Keith Kirabo"
                    value={form.name}
                    onChange={onChange}
                    required
                  />
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="auth-email">Email address</label>
              <div className="input-wrap">
                <span className="input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="3" y="5" width="18" height="14" rx="2.5" />
                    <path d="m4 7 8 6 8-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="teacher@school.edu"
                  value={form.email}
                  onChange={onChange}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="input-wrap">
                <span className="input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="4" y="11" width="16" height="9" rx="2.5" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  placeholder={
                    isRegister ? "At least 8 characters" : "Enter your password"
                  }
                  minLength={isRegister ? 8 : undefined}
                  value={form.password}
                  onChange={onChange}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>

              {isRegister && form.password && (
                <div className={`strength strength--${strength.level}`}>
                  <div className="strength-bars" aria-hidden="true">
                    {[1, 2, 3, 4].map((bar) => (
                      <span
                        key={bar}
                        className={bar <= strength.level ? "bar filled" : "bar"}
                      />
                    ))}
                  </div>
                  <span className="strength-label">{strength.label}</span>
                </div>
              )}
            </div>

            <button type="submit" className="auth-submit" disabled={busy}>
              {busy && <span className="spinner" aria-hidden="true" />}
              <span>
                {busy
                  ? isRegister
                    ? "Creating account..."
                    : "Signing in..."
                  : isRegister
                    ? "Create account"
                    : "Sign in"}
              </span>
            </button>
          </form>

          <p className="auth-switch">
            {isRegister ? "Already have an account?" : "New to Exam Results Analyzer?"}{" "}
            <button
              type="button"
              className="link-btn"
              onClick={() => onModeChange(isRegister ? "login" : "register")}
            >
              {isRegister ? "Sign in" : "Create a teacher account"}
            </button>
          </p>

          <div className="auth-security-note">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M10 2.5L4 5v4.5c0 4.2 2.6 7.3 6 8.5 3.4-1.2 6-4.3 6-8.5V5l-6-2.5Z" />
              <path d="M7.5 10l1.8 1.8 3.4-3.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Secured with BCrypt password hashing &amp; private sessions</span>
          </div>
        </div>
      </main>
    </div>
  );
}

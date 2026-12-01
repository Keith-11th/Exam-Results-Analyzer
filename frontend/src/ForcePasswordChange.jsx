import { useState } from "react";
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

export default function ForcePasswordChange({ user, onComplete, onLogout }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const strength = getPasswordStrength(newPassword);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Please choose a new password different from your default OTP.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not update password.");
        return;
      }
      onComplete(data);
    } catch {
      setError("Cannot reach the backend. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page auth-page--centered">
      <main className="auth-main">
        <div className="auth-panel">
          <div className="auth-heading">
            <h2>Set your personal password</h2>
            <p>
              Welcome, <strong>{user.name}</strong> ({user.email}). You signed in
              with a default one-time password (OTP). Create your own private
              password to continue.
            </p>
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

          <form onSubmit={handleSubmit} className="auth-form-pro">
            <div className="field">
              <label htmlFor="otp-current">Default OTP / Current password</label>
              <div className="input-wrap">
                <span className="input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="4" y="11" width="16" height="9" rx="2.5" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  id="otp-current"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your temporary OTP"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="otp-new">New password</label>
              <div className="input-wrap">
                <span className="input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="4" y="11" width="16" height="9" rx="2.5" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  id="otp-new"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              {newPassword && (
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

            <div className="field">
              <label htmlFor="otp-confirm">Confirm new password</label>
              <div className="input-wrap">
                <span className="input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="4" y="11" width="16" height="9" rx="2.5" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  id="otp-confirm"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Re-enter your new password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <label className="show-pass-check">
              <input
                type="checkbox"
                checked={showPasswords}
                onChange={(e) => setShowPasswords(e.target.checked)}
              />
              <span>Show passwords</span>
            </label>

            <button type="submit" className="auth-submit" disabled={busy}>
              {busy && <span className="spinner" aria-hidden="true" />}
              <span>{busy ? "Saving password..." : "Save password & continue"}</span>
            </button>
          </form>

          <p className="auth-switch">
            Signed into the wrong account?{" "}
            <button type="button" className="link-btn" onClick={onLogout}>
              Log out
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}
